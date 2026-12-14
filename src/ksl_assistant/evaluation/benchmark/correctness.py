"""
Fact-by-fact correctness scoring (correctness v2) - copied unchanged from the experiments repository
(ksl-rag-experiments, src/experiments/model_experiments/score_correctness.py), only the file paths differ.
Run with JUDGE_MODEL=llama3.3:70b (the correctness judge since 17 Nov 2026):

    JUDGE_MODEL=llama3.3:70b python -m ksl_assistant.evaluation.benchmark.correctness \
        --results-dir results/benchmark/<run> --model-file <run>


For each answer:
  1. Take the reviewed facts of its reference answer
     (data/qa_pairs/reference_facts_v1_checked.jsonl; essential or supplementary).
  2. Ask the judge about each fact on its own (one fact per call): is it present,
     missing or contradicted in the answer? The judge first copies the part of the answer
     that states the fact; for "present" / "contradicted" the code checks that this quote
     really is in the answer (one re-ask if not; a different re-ask if it copied the fact).
     A "contradicted" verdict without a real quote from the answer becomes "missing"
     (flagged as contradicted_unverified).
  3. Score = (essential present x 1 + supplementary present x 0.5)
             / (essential x 1 + supplementary x 0.5)
     correct_enough = every essential fact present (so none missing or contradicted)
     acceptable     = correct_enough and faithfulness_v2 >= 0.90 (if that file exists)

Every fact gets a verdict at temperature 0 (caps 300 -> 800 -> verdict only).
Results go to a NEW file; scores.jsonl is never touched. Resumable.

Run on a GPU node with Ollama serving the judge (see scripts/model_experiments/run_correctness_v2.sh):
    python3 src/experiments/model_experiments/score_correctness.py --pilot --run-name pilot2
    python3 src/experiments/model_experiments/score_correctness.py            # all answers
"""
import argparse
import json
import os
import random
import time

from .faithfulness import (JUDGE_MODEL, OLLAMA_URL, SEED, load_jsonl,   # noqa: E402
                                normalise, ollama_chat, quote_found, read_text)

FACTS_FILE = os.path.join(os.environ.get("KSL_HOME", "."), "data", "benchmark", "reference_facts.jsonl")
PROMPTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "prompts")
SYSTEM_PROMPT_FILE = os.path.join(PROMPTS, "judge_system_v1.txt")
FACT_PROMPT_FILE = os.path.join(PROMPTS, "judge_correctness_fact_v3.txt")   # v3: units and systems wording (rules 5, 8)

RESULTS_DIR = "results/benchmark"
MODEL_FILE = "qwen3.8-27b"

VERDICTS = ["present", "missing", "contradicted"]
WEIGHTS = {"essential": 1.0, "supplementary": 0.5}
FAITHFULNESS_MIN = 0.90

# ---------------------------------------------------------------- pilot set
# From the manual review of the 78 non-acceptable answers (Nov 15), with today's fact labels
PILOT_WRONGLY_SCORED = [          # old correctness judge was wrong on these
    "P1_Q21", "P1_Q32", "P2_Q12", "P2_Q16", "P2_Q33", "P2_Q8", "P3_Q20", "P3_Q34",
    "P3_Q39", "P4_Q1", "P4_Q20", "P4_Q24", "P4_Q29", "P4_Q3", "P4_Q33", "P4_Q7",
    "P5_Q12", "P5_Q21", "P5_Q24", "P3_Q32", "P3_Q38", "P4_Q22", "P4_Q35", "P4_Q38", "P4_Q9",
]
PILOT_QWEN_MISSED = ["P1_Q38", "P3_Q2", "P4_Q16", "P2_Q22", "P1_Q4", "P1_Q8"]   # Qwen left out an essential fact
PILOT_N_ACCEPTABLE = 10                                                          # random, fixed seed

FULL_SCHEMA = {                   # evidence first: the judge looks before it decides
    "type": "object",
    "properties": {
        "quote_from_answer": {"type": "string"},
        "verdict": {"type": "string", "enum": VERDICTS},
        "reason": {"type": "string"},
    },
    "required": ["quote_from_answer", "verdict", "reason"],
}
VERDICT_ONLY_SCHEMA = {
    "type": "object",
    "properties": {"verdict": {"type": "string", "enum": VERDICTS}},
    "required": ["verdict"],
}


# ================================================================ judge calls
def parse_reply(text, done_reason):
    if done_reason == "length":
        return None
    try:
        obj = json.loads(text)
    except json.JSONDecodeError:
        return None
    return obj if obj.get("verdict") in VERDICTS else None


def build_prompt(template, question, fact, answer):
    return (template.replace("{question}", question)
                    .replace("{fact}", fact)
                    .replace("{answer}", answer))


def copied_fact(quote, fact, answer):
    """True if the judge's quote is (part of) the fact text but not in the answer."""
    q = normalise(quote)
    return bool(q) and q in normalise(fact) and not quote_found(quote, [answer])


def judge_fact(system, template, question, fact, answer):
    """Steps 1-2: full schema with output caps 300 -> 800 (one re-ask if the quote is not
    in the answer). Step 3: verdict only. A "contradicted" verdict needs a real quote from
    the answer; without one it becomes "missing" (contradicted_unverified = True)."""
    prompt = build_prompt(template, question, fact, answer)
    for step, cap in ((1, 300), (2, 800)):
        text, done = ollama_chat(system, prompt, FULL_SCHEMA, cap)
        obj = parse_reply(text, done)
        if obj is None:
            continue
        result = {"verdict": obj["verdict"], "evidence": obj.get("quote_from_answer", ""),
                  "reason": obj.get("reason", ""), "step": step, "quote_found": None}
        if result["verdict"] in ("present", "contradicted"):
            result["quote_found"] = quote_found(result["evidence"], [answer])
            if not result["quote_found"]:
                if copied_fact(result["evidence"], fact, answer):
                    note = ("\n\nYou copied the fact. Copy the part of the assistant's answer "
                            "that states it, word for word.")
                    result["copied_fact"] = True
                else:
                    note = ("\n\nThe quote you gave was not found word for word in the "
                            "assistant's answer. Copy the part exactly.")
                text2, done2 = ollama_chat(system, prompt + note, FULL_SCHEMA, cap)
                obj2 = parse_reply(text2, done2)
                if obj2 is not None:
                    result.update({"verdict": obj2["verdict"], "evidence": obj2.get("quote_from_answer", ""),
                                   "reason": obj2.get("reason", "")})
                    result["quote_found"] = (quote_found(result["evidence"], [answer])
                                             if result["verdict"] in ("present", "contradicted") else None)
                result["quote_retried"] = True
        if result["verdict"] == "contradicted" and not result["quote_found"]:
            result["verdict"] = "missing"                 # no words from the answer to contradict
            result["contradicted_unverified"] = True
        return result
    prompt += "\n\nReply with the verdict only."
    for _ in range(3):
        text, done = ollama_chat(system, prompt, VERDICT_ONLY_SCHEMA, 30)
        obj = parse_reply(text, done)
        if obj is not None:
            return {"verdict": obj["verdict"], "evidence": "", "reason": "", "step": 3,
                    "quote_found": None}
    raise RuntimeError("Verdict-only call did not return a verdict (should not happen)")


# ================================================================ scoring
def score_answer(system, template, answer_row, facts_row, faithfulness):
    start = time.time()
    answer = answer_row.get("answer") or ""
    judged = []
    for f in facts_row["facts"]:
        r = judge_fact(system, template, facts_row["question"], f["fact"], answer)
        judged.append({"fact": f["fact"], "label": f["label"], **r})

    total = sum(WEIGHTS[j["label"]] for j in judged)
    got = sum(WEIGHTS[j["label"]] for j in judged if j["verdict"] == "present")
    ess = [j for j in judged if j["label"] == "essential"]
    correct_enough = all(j["verdict"] == "present" for j in ess)
    result = {
        "question_id": answer_row["question_id"],
        "correctness_v2": round(got / total, 4) if total else 0.0,
        "correct_enough": correct_enough,
        "n_essential": len(ess),
        "n_essential_present": sum(j["verdict"] == "present" for j in ess),
        "n_essential_missing": sum(j["verdict"] == "missing" for j in ess),
        "n_essential_contradicted": sum(j["verdict"] == "contradicted" for j in ess),
        "n_supplementary": len(judged) - len(ess),
        "n_supplementary_present": sum(j["verdict"] == "present" for j in judged if j["label"] == "supplementary"),
        "n_quote_unverified": sum(1 for j in judged if j.get("quote_found") is False),
        "n_copied_fact": sum(1 for j in judged if j.get("copied_fact")),
        "n_contradicted_unverified": sum(1 for j in judged if j.get("contradicted_unverified")),
        "steps_used": {str(s): sum(1 for j in judged if j["step"] == s) for s in (1, 2, 3)},
        "faithfulness_v2": faithfulness,
        "acceptable": (correct_enough and faithfulness >= FAITHFULNESS_MIN) if faithfulness is not None else None,
        "facts": judged,
        "judge_model": JUDGE_MODEL,
        "prompt_file": FACT_PROMPT_FILE,
        "facts_file": FACTS_FILE,
        "seconds": round(time.time() - start, 1),
    }
    return result


# ================================================================ pilot
def pick_pilot(scores):
    acceptable = sorted(
        qid for qid, s in scores.items()
        if s.get("answerable") and not s.get("refused")
        and (s.get("correctness") or 0) >= 0.7 and (s.get("faithfulness") or 0) >= 0.90
    )
    random_acceptable = random.Random(SEED).sample(acceptable, PILOT_N_ACCEPTABLE)
    groups = {qid: "wrongly_scored" for qid in PILOT_WRONGLY_SCORED}
    groups.update({qid: "qwen_missed" for qid in PILOT_QWEN_MISSED})
    groups.update({qid: "acceptable" for qid in random_acceptable if qid not in groups})
    return groups


def print_pilot_report(groups, scores, results):
    print("\nPilot results (E = essential facts present/total; miss/contr = essential missing/contradicted)")
    print(f"{'group':15s} {'question':9s} {'old':>5s} {'new':>5s}  {'E':>5s}  miss contr  correct_enough")
    for qid, group in sorted(groups.items(), key=lambda x: (x[1], x[0])):
        r = results.get(qid)
        if r is None:
            continue
        old = scores.get(qid, {}).get("correctness")
        e = f"{r['n_essential_present']}/{r['n_essential']}"
        print(f"{group:15s} {qid:9s} {'-' if old is None else round(old, 2)!s:>5s} {r['correctness_v2']:5.2f}  "
              f"{e:>5s}  {r['n_essential_missing']:4d} {r['n_essential_contradicted']:5d}  "
              f"{'yes' if r['correct_enough'] else 'no'}")
    for group in ("wrongly_scored", "qwen_missed", "acceptable"):
        rs = [results[q] for q, g in groups.items() if g == group and q in results]
        print(f"  {group:15s} correct_enough: {sum(r['correct_enough'] for r in rs)}/{len(rs)}")
    print(f"  quotes not found in the answer: {sum(r['n_quote_unverified'] for r in results.values())}")
    print(f"  facts decided by verdict only: {sum(r['steps_used']['3'] for r in results.values())}")
    print(f"  judge copied the fact (re-asked): {sum(r.get('n_copied_fact', 0) for r in results.values())}")
    print(f"  contradicted without a quote -> missing: "
          f"{sum(r.get('n_contradicted_unverified', 0) for r in results.values())}")


def safe_path(path):
    """Never overwrite: add a timestamp if the file already exists."""
    if not os.path.exists(path):
        return path
    stem, ext = os.path.splitext(path)
    return f"{stem}_{time.strftime('%Y%m%d_%H%M%S')}{ext}"


def write_review(path, groups, answers, results):
    """Every answer with each fact's verdict and evidence, for reading."""
    path = safe_path(path)
    with open(path, "w", encoding="utf-8") as f:
        f.write("# Correctness v2 - fact verdicts\n\n")
        for qid, group in sorted(groups.items(), key=lambda x: (x[1], x[0])):
            r = results.get(qid)
            if r is None:
                continue
            f.write(f"## {qid} ({group}) correctness_v2 {r['correctness_v2']:.2f}  "
                    f"correct_enough {'yes' if r['correct_enough'] else 'no'}\n\n")
            f.write("**Answer:**\n\n" + (answers[qid].get("answer") or "") + "\n\n**Facts:**\n\n")
            for j in r["facts"]:
                fact = j["fact"].replace("\n", "\n    ")
                flag = "  (was contradicted, no quote)" if j.get("contradicted_unverified") else ""
                f.write(f"- [{j['label']}] **{j['verdict'].upper()}** (quote found: {j.get('quote_found')}){flag}\n")
                f.write(f"  - FACT: {fact}\n  - EVIDENCE: {j.get('evidence', '')}\n")
                f.write(f"  - REASON: {j.get('reason', '')}\n")
            f.write("\n---\n\n")
    print(f"\nWrote {path}")


# ================================================================ main
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pilot", action="store_true", help="Score only the pilot answers")
    parser.add_argument("--model-file", default=MODEL_FILE)
    parser.add_argument("--results-dir", default=RESULTS_DIR)
    parser.add_argument("--run-name", default="",
                        help="Label for the output file, e.g. pilot1 (never overwrites an earlier run)")
    args = parser.parse_args()

    base = os.path.join(args.results_dir, args.model_file)
    answers = load_jsonl(base + ".jsonl")
    scores = load_jsonl(base + ".scores.jsonl")
    facts = load_jsonl(FACTS_FILE)
    faith = load_jsonl(base + ".faithfulness_v2.jsonl")      # empty if it does not exist
    run_name = args.run_name or ("pilot" if args.pilot else "")
    out_path = base + ".correctness_v2" + (f"_{run_name}" if run_name else "") + ".jsonl"

    if args.pilot:
        groups = pick_pilot(scores)
        with open(base + f".correctness_v2_{run_name}_ids.json", "w") as f:
            json.dump(groups, f, indent=2)
        todo = list(groups)
    else:
        groups = None
        todo = [qid for qid, s in scores.items()
                if s.get("answerable") and not s.get("refused")]   # same scope as faithfulness v2
    missing_facts = [q for q in todo if q not in facts]
    if missing_facts:
        raise SystemExit(f"STOP: no reference facts for {missing_facts}")

    done = load_jsonl(out_path)                                    # resume
    system = read_text(SYSTEM_PROMPT_FILE)
    template = read_text(FACT_PROMPT_FILE)

    print(f"Judge {JUDGE_MODEL} at {OLLAMA_URL}")
    print(f"Facts from {FACTS_FILE}; faithfulness_v2 for {len(faith)} answers")
    print(f"Scoring {len(todo)} answers ({len(done)} already done) -> {out_path}")
    with open(out_path, "a", encoding="utf-8") as f:
        for i, qid in enumerate(todo, 1):
            if qid in done:
                continue
            fv = faith.get(qid, {}).get("faithfulness_v2")
            result = score_answer(system, template, answers[qid], facts[qid], fv)
            f.write(json.dumps(result, ensure_ascii=False) + "\n")
            f.flush()
            done[qid] = result
            print(f"[{i}/{len(todo)}] {qid}  correctness_v2={result['correctness_v2']:.2f}  "
                  f"essential {result['n_essential_present']}/{result['n_essential']}  "
                  f"{result['seconds']}s", flush=True)

    if args.pilot:
        print_pilot_report(groups, scores, done)
        write_review(base + f".correctness_v2_{run_name}_review.md", groups, answers, done)
    else:
        rs = [done[q] for q in todo if q in done]
        acc = sum(1 for r in rs if r["acceptable"])
        print(f"\nScored {len(rs)} answers; correct_enough {sum(r['correct_enough'] for r in rs)}; "
              f"acceptable (with faithfulness_v2 >= {FAITHFULNESS_MIN}) {acc}")


if __name__ == "__main__":
    main()
