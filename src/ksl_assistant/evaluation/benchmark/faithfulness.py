"""
Claim-by-claim faithfulness scoring (faithfulness v2) - copied unchanged from the experiments repository
(ksl-rag-experiments, src/experiments/model_experiments/score_faithfulness.py), only the file paths differ, so the
numbers stay comparable with the model comparison and the fine-tuning results.

    python -m ksl_assistant.evaluation.benchmark.faithfulness --results-dir results/benchmark/<run> --model-file <run>


For each answer:
  1. Split the answer into claims with a rule-based splitter. Each sentence,
     list item, table row or code block is one claim. Headings and lines ending
     with ':' (they only introduce what follows) are passed as context only.
     Later sentences of a paragraph or list item also get the previous sentence
     as context. RST tables in the chunks are rewritten as one line per row.
  2. Judge each claim on its own (one claim per call) against the 3 retrieved
     chunks, with Ollama structured output so the reply always matches the schema.
  3. For "supported" / "contradicted", check that the judge's quote really
     appears in the chunks (the evidence may be two passages joined by "...";
     each part is checked).
  4. Score = supported / (supported + not supported + contradicted).

Every claim gets a verdict at temperature 0 (fallback steps 1-4, see judge_claim).
Results go to a NEW file; scores.jsonl is never touched. Resumable.

Run on a GPU node with Ollama serving llama3.1:70b (see the sbatch script).
    python3 src/experiments/model_experiments/score_faithfulness.py --pilot --run-name pilot3
    python3 src/experiments/model_experiments/score_faithfulness.py            # all answers
"""
import argparse
import difflib
import json
import os
import random
import re
import time
import urllib.error
import urllib.request

def _ollama_url():
    """Use the host/port the job script started Ollama on (it may pick a free port)."""
    host = os.environ.get("OLLAMA_HOST", "127.0.0.1:11434")
    if not host.startswith("http"):
        host = "http://" + host
    return host.rstrip("/") + "/api/chat"


OLLAMA_URL = _ollama_url()
JUDGE_MODEL = os.environ.get("JUDGE_MODEL", "llama3.1:70b")
NUM_CTX = 16384
SEED = 42

PROMPTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "prompts")
SYSTEM_PROMPT_FILE = os.path.join(PROMPTS, "judge_system_v1.txt")
CLAIM_PROMPT_FILE = os.path.join(PROMPTS, "judge_faithfulness_claim_v2.txt")   # v2: rules 8-10, 1-2 passages of evidence

RESULTS_DIR = "results/benchmark"
MODEL_FILE = "qwen3.8-27b"

VERDICTS = ["supported", "not supported", "contradicted", "not a claim"]
QUOTE_MATCH_MIN = 0.90          # share of the quote that must appear in one chunk

# ---------------------------------------------------------------- pilot set
# From the manual review of the 78 non-acceptable answers (Nov 15)
PILOT_GROUNDED_LOW = [            # grounded on reading, scored < 0.90 by the old method
    "P1_Q10", "P1_Q13", "P1_Q18", "P1_Q22", "P1_Q28", "P2_Q14", "P2_Q17", "P2_Q2",
    "P2_Q34", "P2_Q4", "P3_Q28", "P3_Q37", "P3_Q38", "P4_Q22", "P4_Q25", "P4_Q34",
]
PILOT_UNGROUNDED = ["P4_Q32", "P4_Q40", "P5_Q27"]   # really add content not in the chunks
PILOT_N_ACCEPTABLE = 14                              # random acceptable answers, fixed seed
# Relabelled after reading the pilot-2 flags: these answers really add facts not in the chunks
GROUP_OVERRIDES = {"P2_Q14": "ungrounded", "P2_Q2": "ungrounded", "P3_Q9": "ungrounded"}

# Claim-level checks (the main pass test for pilot 3). Each entry:
# (question_id, text that appears in the claim, expected result)
CLAIM_CHECKS = [
    # judge mistakes in pilot 2 -> should now be supported
    ("P4_Q8",  "links to by default", "supported"),
    ("P1_Q37", "consult the relevant policies", "supported"),
    ("P2_Q4",  "gpu:v100:1", "supported"),
    ("P3_Q9",  "--mem=50G", "supported"),
    ("P2_Q31", "example SLURM job script", "supported"),
    # added content -> must be flagged (rule 10 for P4_Q32)
    ("P4_Q32", "important for performance tuning", "flagged"),
    # correct flags in pilot 2 -> must stay flagged
    ("P4_Q40", "23 GB/s", "flagged"),
    ("P4_Q40", "51 GB/s", "flagged"),
    ("P5_Q27", "PuTTYgen typically saves", "flagged"),
    ("P5_Q27", "verify the location again", "flagged"),
    ("P2_Q2",  "does not explicitly name the default partition", "flagged"),
    ("P2_Q2",  "sinfo", "flagged"),
    ("P2_Q14", "load the `pytorch` module", "flagged"),
    ("P2_Q17", "on each node", "flagged"),
    ("P3_Q9",  "standard transfer tools", "flagged"),
]

# ---------------------------------------------------------------- JSON schemas
FULL_SCHEMA = {                  # evidence first: the judge looks before it decides
    "type": "object",
    "properties": {
        "evidence": {"type": "string"},
        "verdict": {"type": "string", "enum": VERDICTS},
        "reason": {"type": "string"},
    },
    "required": ["evidence", "verdict", "reason"],
}
VERDICT_ONLY_SCHEMA = {
    "type": "object",
    "properties": {"verdict": {"type": "string", "enum": VERDICTS}},
    "required": ["verdict"],
}


# ================================================================ helpers
def load_jsonl(path):
    rows = {}
    if not os.path.exists(path):
        return rows
    with open(path) as f:
        for line in f:
            line = line.strip()
            if line:
                r = json.loads(line)
                rows[r["question_id"]] = r
    return rows


def read_text(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def has_content(text):
    return re.search(r"[A-Za-z0-9]", text or "") is not None


# ================================================================ claim splitter
LIST_RE = re.compile(r"^(?:[-*+•]|\d+[.)])\s+")
HEADING_RE = re.compile(r"^#{1,6}\s+")
BOLD_LINE_RE = re.compile(r"^\*\*[^*]+\*\*:?$")
TABLE_SEP_RE = re.compile(r"^\|?[\s:\-|]+\|?$")
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z\"'`*(\[])")


def split_sentences(text):
    return [s.strip() for s in SENTENCE_SPLIT_RE.split(text) if has_content(s)]


def split_claims(answer):
    """Return a list of {"context": ..., "claim": ...}."""
    claims = []
    intro = ""          # last heading or line ending with ':'
    parent = ""         # last top-level list item (context for nested items)
    last_text = ""      # last non-empty text line (context for code blocks)
    table_header = None
    in_code, code_lines, code_ctx = False, [], ""

    def add(ctx, text):
        if has_content(text):
            claims.append({"context": ctx, "claim": text.strip()})

    def add_sentences(ctx, text):
        """One claim per sentence; later sentences also get the previous sentence
        as context, so words like 'it' or 'this' keep their meaning."""
        previous = ""
        for sentence in split_sentences(text):
            full_ctx = " ".join(x for x in (ctx, previous) if x)
            add(full_ctx, sentence)
            previous = sentence

    for raw in (answer or "").split("\n"):
        line = raw.rstrip()
        stripped = line.strip()

        # code blocks: one claim each
        if stripped.startswith("```"):
            if not in_code:
                in_code, code_lines, code_ctx = True, [line], last_text
            else:
                code_lines.append(line)
                add(code_ctx, "\n".join(code_lines))
                in_code = False
            continue
        if in_code:
            code_lines.append(line)
            continue

        if not stripped:
            continue

        # tables: one claim per row, header as context
        if stripped.startswith("|"):
            if TABLE_SEP_RE.match(stripped):
                continue
            if table_header is None:
                table_header = stripped
            else:
                add(table_header, stripped)
            continue
        table_header = None

        # headings and bold-only lines: context only
        if HEADING_RE.match(stripped) or BOLD_LINE_RE.match(stripped):
            intro = stripped
            last_text = stripped
            continue

        indent = len(line) - len(line.lstrip())

        # list items: one claim per sentence, intro/parent as context.
        # An item ending with ':' only introduces what follows -> context only.
        if LIST_RE.match(stripped):
            body = LIST_RE.sub("", stripped)
            ctx = intro if indent == 0 else (parent or intro)
            if not body.endswith(":"):
                add_sentences(ctx, body)
            if indent == 0:
                parent = body
                if body.endswith(":"):
                    intro = body
            last_text = body
            continue

        # ordinary paragraph line: one claim per sentence.
        # A line ending with ':' only introduces what follows -> context only.
        if stripped.endswith(":"):
            intro = stripped
            parent = ""
        else:
            add_sentences(intro, stripped)
        last_text = stripped

    if in_code and code_lines:      # unclosed code block
        add(code_ctx, "\n".join(code_lines))
    return claims


# ================================================================ table rewriting
ROW_RE = re.compile(r"^(\s*)\* -(?:\s(.*))?$")
CELL_RE = re.compile(r"^(\s*)-(?:\s(.*))?$")
TABLE_OPTION_RE = re.compile(r"^\s*:(widths|header-rows|stub-columns|class|align|width):")


def rewrite_tables(text):
    """Rewrite RST list-tables ('* - a' / '  - b' lines) as one line per row:
    '| a | b | c |'. Used only for what the judge reads; stored chunks are unchanged."""
    out, rows, row, row_indent = [], [], None, None

    def flush():
        nonlocal rows, row
        if row is not None:
            rows.append(row)
        for r in rows:
            out.append("| " + " | ".join(c.strip() for c in r) + " |")
        rows, row = [], None

    for line in text.split("\n"):
        if TABLE_OPTION_RE.match(line):
            continue
        m = ROW_RE.match(line)
        if m:
            if row is not None:
                rows.append(row)
            row_indent = len(m.group(1))
            row = [m.group(2) or ""]
            continue
        if row is not None:
            c = CELL_RE.match(line)
            if c and len(c.group(1)) == row_indent + 2:
                row.append(c.group(2) or "")
                continue
            if not line.strip():
                continue
            if len(line) - len(line.lstrip()) > row_indent:     # text inside a cell
                row[-1] = (row[-1] + " " + line.strip()).strip()
                continue
            flush()                                              # table ended
        out.append(line)
    flush()
    return "\n".join(out)


def split_into_parts(claim):
    """Used by fallback step 3: break a large claim into smaller parts."""
    if claim.strip().startswith("```"):
        parts = [l for l in claim.split("\n") if has_content(l) and not l.strip().startswith("```")]
    else:
        parts = split_sentences(claim)
        if len(parts) < 2:
            parts = [p for p in re.split(r";\s+|,\s+(?=and\s|or\s)", claim) if has_content(p)]
    return parts if len(parts) >= 2 else []


# ================================================================ judge calls
def ollama_chat(system, user, schema, num_predict):
    body = {
        "model": JUDGE_MODEL,
        "messages": [{"role": "system", "content": system},
                     {"role": "user", "content": user}],
        "stream": False,
        "format": schema,
        "options": {"temperature": 0, "seed": SEED, "num_ctx": NUM_CTX,
                    "num_predict": num_predict},
    }
    data = json.dumps(body).encode("utf-8")
    last_error = None
    for attempt in range(3):            # network/server retries only
        try:
            req = urllib.request.Request(OLLAMA_URL, data=data,
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=900) as resp:
                out = json.loads(resp.read().decode("utf-8"))
            return out["message"]["content"], out.get("done_reason")
        except (urllib.error.URLError, TimeoutError, KeyError) as e:
            last_error = e
            time.sleep(10)
    raise RuntimeError(f"Ollama call failed 3 times: {last_error}")


def parse_reply(text, done_reason):
    """Return the parsed dict, or None if the reply was cut off or is not valid."""
    if done_reason == "length":
        return None
    try:
        obj = json.loads(text)
    except json.JSONDecodeError:
        return None
    if obj.get("verdict") not in VERDICTS:
        return None
    return obj


def normalise(text):
    text = (text or "").lower()
    text = re.sub(r"[`*_\"']", "", text)
    return re.sub(r"\s+", " ", text).strip()


def quote_found(quote, chunks):
    """True if every part of the evidence (parts separated by '...') is in a chunk."""
    parts = [p for p in re.split(r"\.\.\.|\u2026", quote or "") if has_content(p)]
    if not parts:
        return False
    return all(_part_found(p, chunks) for p in parts)


def _part_found(part, chunks):
    q = normalise(part)
    if not q:
        return False
    for chunk in chunks:
        c = normalise(chunk)
        if q in c:
            return True
        m = difflib.SequenceMatcher(None, q, c, autojunk=False).find_longest_match(0, len(q), 0, len(c))
        if m.size / len(q) >= QUOTE_MATCH_MIN:
            return True
    return False


def build_prompt(template, context, claim, chunks, chunk_ids):
    docs = "\n\n".join(f"Document {i + 1} ({chunk_ids[i] if i < len(chunk_ids) else ''}):\n{c}"
                       for i, c in enumerate(chunks))
    return (template.replace("{context}", context or "(none)")
                    .replace("{claim}", claim)
                    .replace("{documents}", docs))


def judge_once(system, template, context, claim, chunks, chunk_ids):
    """Steps 1-2: full-schema call, then the same call with a larger output cap."""
    prompt = build_prompt(template, context, claim, chunks, chunk_ids)
    for step, cap in ((1, 300), (2, 800)):
        text, done = ollama_chat(system, prompt, FULL_SCHEMA, cap)
        obj = parse_reply(text, done)
        if obj is None:
            continue
        result = {"verdict": obj["verdict"], "quote": obj.get("evidence", ""),
                  "reason": obj.get("reason", ""), "step": step, "quote_found": None}
        if result["verdict"] in ("supported", "contradicted"):
            result["quote_found"] = quote_found(result["quote"], chunks)
            if not result["quote_found"]:          # one re-ask for an exact quote
                retry_prompt = prompt + ("\n\nThe evidence you gave was not found word for word "
                                         "in the documents. Copy the passage exactly.")
                text2, done2 = ollama_chat(system, retry_prompt, FULL_SCHEMA, cap)
                obj2 = parse_reply(text2, done2)
                if obj2 is not None:
                    result.update({"verdict": obj2["verdict"], "quote": obj2.get("evidence", ""),
                                   "reason": obj2.get("reason", "")})
                    result["quote_found"] = (quote_found(result["quote"], chunks)
                                             if result["verdict"] in ("supported", "contradicted")
                                             else None)
                result["quote_retried"] = True
        return result
    return None


def judge_verdict_only(system, template, context, claim, chunks, chunk_ids):
    """Step 4: the reply can only be one of the verdict words."""
    prompt = build_prompt(template, context, claim, chunks, chunk_ids)
    prompt += "\n\nReply with the verdict only."
    for _ in range(3):
        text, done = ollama_chat(system, prompt, VERDICT_ONLY_SCHEMA, 30)
        obj = parse_reply(text, done)
        if obj is not None:
            return {"verdict": obj["verdict"], "quote": "", "reason": "", "step": 4,
                    "quote_found": None}
    raise RuntimeError("Verdict-only call did not return a verdict (should not happen)")


def combine(verdicts):
    """Step 3 aggregation for a claim judged in parts."""
    if "contradicted" in verdicts:
        return "contradicted"
    if "not supported" in verdicts:
        return "not supported"
    if all(v == "not a claim" for v in verdicts):
        return "not a claim"
    return "supported"


def judge_claim(system, template, context, claim, chunks, chunk_ids):
    result = judge_once(system, template, context, claim, chunks, chunk_ids)
    if result is not None:
        return result
    parts = split_into_parts(claim)                    # step 3
    if parts:
        part_results = []
        for part in parts:
            r = judge_once(system, template, context, part, chunks, chunk_ids)
            if r is None:
                r = judge_verdict_only(system, template, context, part, chunks, chunk_ids)
            part_results.append({"part": part, **r})
        return {"verdict": combine([p["verdict"] for p in part_results]), "quote": "",
                "reason": "judged in parts", "step": 3, "quote_found": None,
                "parts": part_results}
    return judge_verdict_only(system, template, context, claim, chunks, chunk_ids)


# ================================================================ scoring
def score_answer(system, template, answer_row):
    # The judge reads the chunks with RST tables rewritten as one line per row
    chunks = [rewrite_tables(c) for c in (answer_row.get("contexts") or [])]
    chunk_ids = answer_row.get("chunk_ids") or []
    start = time.time()
    claims = split_claims(answer_row.get("answer") or "")
    judged = []
    for c in claims:
        r = judge_claim(system, template, c["context"], c["claim"], chunks, chunk_ids)
        judged.append({**c, **r})

    counts = {v: sum(1 for j in judged if j["verdict"] == v) for v in VERDICTS}
    factual = counts["supported"] + counts["not supported"] + counts["contradicted"]
    return {
        "question_id": answer_row["question_id"],
        "faithfulness_v2": (counts["supported"] / factual) if factual else 1.0,
        "no_factual_claims": factual == 0,
        "n_claims": factual,
        "n_supported": counts["supported"],
        "n_not_supported": counts["not supported"],
        "n_contradicted": counts["contradicted"],
        "n_not_a_claim": counts["not a claim"],
        "n_quote_unverified": sum(1 for j in judged if j.get("quote_found") is False),
        "steps_used": {str(s): sum(1 for j in judged if j["step"] == s) for s in (1, 2, 3, 4)},
        "claims": judged,
        "judge_model": JUDGE_MODEL,
        "prompt_file": CLAIM_PROMPT_FILE,
        "seconds": round(time.time() - start, 1),
    }


def pick_pilot(scores):
    acceptable = sorted(
        qid for qid, s in scores.items()
        if s.get("answerable") and not s.get("refused")
        and (s.get("correctness") or 0) >= 0.7 and (s.get("faithfulness") or 0) >= 0.90
    )
    random_acceptable = random.Random(SEED).sample(acceptable, PILOT_N_ACCEPTABLE)
    groups = {qid: "grounded_low" for qid in PILOT_GROUNDED_LOW}
    groups.update({qid: "ungrounded" for qid in PILOT_UNGROUNDED})
    groups.update({qid: "acceptable" for qid in random_acceptable})
    groups.update({qid: g for qid, g in GROUP_OVERRIDES.items() if qid in groups})
    return groups


def print_pilot_report(groups, scores, results):
    print("\nPilot results")
    print(f"{'group':14s} {'question':9s} {'old':>5s} {'new':>5s}  flagged  steps(1/2/3/4)  pass")
    tally = {}
    for qid, group in sorted(groups.items(), key=lambda x: (x[1], x[0])):
        r = results.get(qid)
        if r is None:
            continue
        old = scores[qid].get("faithfulness")
        new = r["faithfulness_v2"]
        flagged = r["n_not_supported"] + r["n_contradicted"]
        if group == "ungrounded":
            ok = flagged >= 1
        else:
            ok = new >= 0.90
        tally.setdefault(group, [0, 0])
        tally[group][0] += ok
        tally[group][1] += 1
        st = r["steps_used"]
        print(f"{group:14s} {qid:9s} {old if old is None else round(old, 2)!s:>5s} {new:5.2f}  "
              f"{flagged:7d}  {st['1']}/{st['2']}/{st['3']}/{st['4']:<10}  {'yes' if ok else 'NO'}")
    print()
    for group, (ok, n) in tally.items():
        print(f"  {group:14s} {ok}/{n} pass")
    unverified = sum(r["n_quote_unverified"] for r in results.values())
    step4 = sum(r["steps_used"]["4"] for r in results.values())
    print(f"  quotes kept but not found in chunks: {unverified}")
    print(f"  claims decided by step 4 (verdict only): {step4}")

    print("\nClaim checks")
    ok_count = 0
    for qid, text, expected in CLAIM_CHECKS:
        r = results.get(qid)
        matches = [c for c in (r or {}).get("claims", []) if text in c["claim"]]
        if not matches:
            print(f"  ??   {qid:7s} '{text}' -> claim not found")
            continue
        verdict = matches[0]["verdict"]
        got = "flagged" if verdict in ("not supported", "contradicted") else verdict
        ok = got == expected
        ok_count += ok
        print(f"  {'ok  ' if ok else 'FAIL'} {qid:7s} '{text}' -> {verdict} (expected {expected})")
    print(f"  {ok_count}/{len(CLAIM_CHECKS)} claim checks pass")


def safe_path(path):
    """Never overwrite: add a timestamp if the file already exists."""
    if not os.path.exists(path):
        return path
    stem, ext = os.path.splitext(path)
    return f"{stem}_{time.strftime('%Y%m%d_%H%M%S')}{ext}"


def write_flagged_report(path, groups, answers, results):
    """Every flagged claim with its evidence, plus the answer's chunks, for reading."""
    path = safe_path(path)
    with open(path, "w", encoding="utf-8") as f:
        f.write("# Faithfulness v2 - flagged claims\n\n")
        for qid, group in sorted(groups.items(), key=lambda x: (x[1], x[0])):
            r = results.get(qid)
            if r is None:
                continue
            flagged = [c for c in r["claims"] if c["verdict"] in ("not supported", "contradicted")]
            if not flagged and group != "ungrounded":
                continue
            row = answers[qid]
            f.write(f"## {qid} ({group}) faithfulness_v2 {r['faithfulness_v2']:.2f}\n\n")
            f.write(f"**Question:** {row.get('question', '')}\n\n")
            f.write("**Answer:**\n\n" + (row.get("answer") or "") + "\n\n")
            shown = flagged if flagged else r["claims"]
            f.write("**Flagged claims:**\n\n" if flagged else "**All claims (nothing flagged):**\n\n")
            for c in shown:
                f.write(f"- {c['verdict'].upper()} (quote found: {c.get('quote_found')})\n")
                f.write(f"  - CONTEXT: {c['context']}\n  - CLAIM: {c['claim']}\n")
                f.write(f"  - EVIDENCE: {c.get('quote', '')}\n  - REASON: {c.get('reason', '')}\n")
            f.write("\n")
            ids = row.get("chunk_ids") or []
            for i, text in enumerate(row.get("contexts") or []):
                f.write(f"### Chunk {i + 1} - {ids[i] if i < len(ids) else ''}\n\n")
                f.write("~~~~text\n" + rewrite_tables(str(text)) + "\n~~~~\n\n")
            f.write("---\n\n")
    print(f"\nWrote {path}")


# ================================================================ main
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pilot", action="store_true", help="Score only the ~33 pilot answers")
    parser.add_argument("--model-file", default=MODEL_FILE)
    parser.add_argument("--results-dir", default=RESULTS_DIR)
    parser.add_argument("--run-name", default="",
                        help="Label for the output file, e.g. pilot2 (never overwrites an earlier run)")
    args = parser.parse_args()

    base = os.path.join(args.results_dir, args.model_file)
    answers = load_jsonl(base + ".jsonl")
    scores = load_jsonl(base + ".scores.jsonl")
    run_name = args.run_name or ("pilot" if args.pilot else "")
    out_path = base + ".faithfulness_v2" + (f"_{run_name}" if run_name else "") + ".jsonl"

    if args.pilot:
        groups = pick_pilot(scores)
        with open(base + f".faithfulness_v2_{run_name}_ids.json", "w") as f:
            json.dump(groups, f, indent=2)
        todo = list(groups)
    else:
        groups = None
        todo = [qid for qid, s in scores.items()
                if s.get("answerable") and not s.get("refused")]   # same scope as before

    done = load_jsonl(out_path)                                    # resume
    system = read_text(SYSTEM_PROMPT_FILE)
    template = read_text(CLAIM_PROMPT_FILE)

    print(f"Judge {JUDGE_MODEL} at {OLLAMA_URL}")
    print(f"Scoring {len(todo)} answers ({len(done)} already done) -> {out_path}")
    with open(out_path, "a", encoding="utf-8") as f:
        for i, qid in enumerate(todo, 1):
            if qid in done:
                continue
            result = score_answer(system, template, answers[qid])
            f.write(json.dumps(result, ensure_ascii=False) + "\n")
            f.flush()
            done[qid] = result
            print(f"[{i}/{len(todo)}] {qid}  faithfulness_v2={result['faithfulness_v2']:.2f}  "
                  f"claims={result['n_claims']}  {result['seconds']}s", flush=True)

    if args.pilot:
        print_pilot_report(groups, scores, done)
        write_flagged_report(base + f".faithfulness_v2_{run_name}_flagged.md", groups, answers, done)


if __name__ == "__main__":
    main()
