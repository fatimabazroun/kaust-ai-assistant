"""Step 2 of the benchmark: which answers are refusals. The same check as the experiments
(evaluate_answers.judge_refusal / score_refusals.py): the exact refusal sentence counts as refused without the
judge; any other answer goes to the judge (llama3.1:70b) with prompts/judge_refusal_v1.txt, which counts a reply
as refused only if it gives no substantive answer.

    python -m ksl_assistant.evaluation.benchmark.refusals --results-dir results/benchmark/<run> --model-file <run>

Writes <run>.scores.jsonl (answerable, refused, method), which the faithfulness and correctness steps read.
Resumable. Needs Ollama serving the judge (OLLAMA_HOST, JUDGE_MODEL).

Libraries: argparse, json, os, time, urllib (built in).
"""
import argparse
import json
import os
import time
import urllib.request

from .faithfulness import load_jsonl, read_text

HERE = os.path.dirname(os.path.abspath(__file__))
JUDGE_MODEL = os.environ.get("JUDGE_MODEL", "llama3.1:70b")
HOST = os.environ.get("OLLAMA_HOST", "127.0.0.1:11434")
OLLAMA_URL = (HOST if HOST.startswith("http") else "http://" + HOST).rstrip("/")
# as in the experiments: 4 tries at temperature 0, then a longer reply allowed, then a little randomness
ATTEMPT_PLAN = [(0.0, 16384, 6144)] * 4 + [(0.0, 32768, 16384), (0.3, 32768, 16384)]
REFUSALS = ("This isn't covered in the KSL documentation. Please contact help@hpc.kaust.edu.sa and the team can help.",
            "I don't have enough information in the KSL documentation to answer this.")


def prompt_text(name: str) -> str:
    """Prompt without comment lines (lines starting with #), as the experiments read it."""
    text = read_text(os.path.join(HERE, "prompts", name))
    return "\n".join(line for line in text.splitlines() if not line.startswith("#")).strip()


def judge_json(system_prompt, prompt, temperature, num_ctx, num_predict):
    body = {"model": JUDGE_MODEL, "stream": False, "format": "json",
            "options": {"temperature": temperature, "num_ctx": num_ctx, "num_predict": num_predict},
            "messages": [{"role": "system", "content": system_prompt}, {"role": "user", "content": prompt}]}
    req = urllib.request.Request(OLLAMA_URL + "/api/chat", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=900) as r:
        reply = json.loads(r.read())
    if "message" not in reply:
        raise RuntimeError(f"Ollama returned no message: {reply.get('error', reply)}")
    return json.loads(reply["message"]["content"])


def judge_refusal(question, answer, rules, system_prompt):
    prompt = (f"{rules}\n\nQuestion:\n{question}\n\nActual output:\n{answer}\n\n"
              'Respond with only a JSON object in this exact format, with no other text:\n'
              '{"refused": true or false, "reason": "<short reason with a brief excerpt>"}')
    error = None
    for attempt, (temperature, num_ctx, num_predict) in enumerate(ATTEMPT_PLAN, start=1):
        try:
            verdict = judge_json(system_prompt, prompt, temperature, num_ctx, num_predict)
            if isinstance(verdict.get("refused"), bool) and verdict.get("reason"):
                return verdict["refused"], verdict["reason"], attempt, None
            error = f"invalid verdict: {verdict}"
        except Exception as e:                       # noqa: BLE001 - recorded, retried
            error = f"{type(e).__name__}: {e}"
    return None, None, len(ATTEMPT_PLAN), error


def check(row, rules, system_prompt) -> dict:
    out = {k: row[k] for k in ("question_id", "question_type", "answerable", "model", "reasoning", "k")}
    out.update({"answer_status": row["status"], "judge_errors": [], "judge_unsure": False,
                "scored_by": "ksl_assistant.evaluation.benchmark.refusals"})
    answer = (row.get("answer") or "").strip()
    if row["status"] != "ok" or not answer:
        out["refused"] = None                        # failed or cut-off answers are counted, not scored
    elif answer in REFUSALS:
        out.update({"refused": True, "refusal_method": "exact_fallback", "refusal_reason": "exact refusal sentence"})
    else:
        refused, reason, attempts, error = judge_refusal(row["question"], answer, rules, system_prompt)
        out.update({"refused": refused, "refusal_method": "judge", "refusal_reason": reason,
                    "refusal_attempts": attempts})
        if error:
            out["judge_errors"].append(f"refusal: {error}")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results-dir", required=True)
    ap.add_argument("--model-file", required=True)
    a = ap.parse_args()
    base = os.path.join(a.results_dir, a.model_file)
    answers = load_jsonl(base + ".jsonl")
    done = load_jsonl(base + ".scores.jsonl")
    rules, system_prompt = prompt_text("judge_refusal_v1.txt"), prompt_text("judge_system_v1.txt")
    print(f"Refusal check: {len(answers)} answers ({len(done)} done), judge {JUDGE_MODEL} at {OLLAMA_URL}", flush=True)
    with open(base + ".scores.jsonl", "a", encoding="utf-8") as f:
        for qid, row in answers.items():
            if qid in done:
                continue
            t0 = time.perf_counter()
            r = check(row, rules, system_prompt)
            r["scoring_seconds"] = round(time.perf_counter() - t0, 1)
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
            f.flush()
            print(f"{qid:>7}  refused={r.get('refused')}  {r.get('refusal_method', '')}", flush=True)


if __name__ == "__main__":
    main()
