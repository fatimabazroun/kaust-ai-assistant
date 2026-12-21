"""Step 2b of the benchmark: two more judge scores, as in RAGAS (the most used RAG evaluation framework).

    python -m ksl_assistant.evaluation.benchmark.quality --results-dir results/benchmark/<run> --model-file <run>

For each answerable question that was answered (not refused, after the refusal step):
  answer relevancy    does the answer address what was asked? fully = 1, partly = 0.5, not = 0
                      (prompts/judge_relevancy_v1.txt; not whether it is true: that is correctness/faithfulness)
  context precision   which of the chunks the search gave the model are useful for the question, given the
                      reference answer (prompts/judge_context_precision_v1.txt), all chunks judged in one call.
                      Score as in RAGAS: the mean of precision@i over the positions i of the useful chunks
                      (1 = every useful chunk ranked above every useless one; 0 = none useful)

Writes <run>.quality.jsonl (resumable). Needs Ollama serving the judge (OLLAMA_HOST, JUDGE_MODEL, default
llama3.1:70b, the faithfulness judge), and the refusal step first (<run>.scores.jsonl).

Libraries: argparse, json, os, time (built in); the refusal step's judge call.
"""
import argparse
import json
import os
import time

from .answer import load_questions
from .faithfulness import load_jsonl
from .refusals import ATTEMPT_PLAN, JUDGE_MODEL, OLLAMA_URL, judge_json, prompt_text

RELEVANCY = {"fully": 1.0, "partly": 0.5, "not": 0.0}


def context_precision(useful: list) -> float:
    """RAGAS context precision@k: mean over the useful positions i of (useful in the top i) / i."""
    hits, total = 0, 0.0
    for i, u in enumerate(useful, 1):
        if u:
            hits += 1
            total += hits / i
    return round(total / hits, 4) if hits else 0.0


def ask(system_prompt: str, prompt: str, valid) -> tuple:
    """The judge's JSON verdict, retried as in the refusal step. (verdict or None, error)."""
    error = None
    for temperature, num_ctx, num_predict in ATTEMPT_PLAN:
        try:
            v = judge_json(system_prompt, prompt, temperature, num_ctx, num_predict)
            if valid(v):
                return v, None
            error = f"invalid verdict: {v}"
        except Exception as e:                      # noqa: BLE001 - recorded, retried
            error = f"{type(e).__name__}: {e}"
    return None, error


def judge_relevancy(question, answer, rules, system_prompt) -> dict:
    prompt = (f"{rules}\n\nQuestion:\n{question}\n\nActual output:\n{answer}\n\n"
              "Respond with only a JSON object in this exact format, with no other text:\n"
              '{"verdict": "fully" or "partly" or "not", "reason": "<short reason>"}')
    v, err = ask(system_prompt, prompt, lambda v: v.get("verdict") in RELEVANCY)
    return {"answer_relevancy": RELEVANCY[v["verdict"]] if v else None,
            "relevancy_reason": (v or {}).get("reason"), "relevancy_error": err}


def judge_context(question, reference, chunks, rules, system_prompt) -> dict:
    shown = "\n\n".join(f"[Chunk {i}]\n{c[:3000]}" for i, c in enumerate(chunks, 1))
    prompt = (f"{rules}\n\nQuestion:\n{question}\n\nReference answer:\n{reference}\n\nRetrieved chunks:\n{shown}\n\n"
              f"Respond with only a JSON object in this exact format, with no other text: one true/false per chunk, "
              f"in order ({len(chunks)} values):\n"
              '{"useful": [true, false, ...], "reason": "<short reason>"}')
    ok = lambda v: isinstance(v.get("useful"), list) and len(v["useful"]) == len(chunks) and \
        all(isinstance(x, bool) for x in v["useful"])                                       # noqa: E731
    v, err = ask(system_prompt, prompt, ok)
    return {"context_precision": context_precision(v["useful"]) if v else None,
            "chunks_useful": v["useful"] if v else None, "context_error": err}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--results-dir", required=True)
    ap.add_argument("--model-file", required=True)
    a = ap.parse_args()
    base = os.path.join(a.results_dir, a.model_file)
    answers, scores = load_jsonl(base + ".jsonl"), load_jsonl(base + ".scores.jsonl")
    done = load_jsonl(base + ".quality.jsonl")
    refs = {q["question_id"]: q["reference_answer"] for q in load_questions()}
    rel_rules, ctx_rules = prompt_text("judge_relevancy_v1.txt"), prompt_text("judge_context_precision_v1.txt")
    system_prompt = prompt_text("judge_system_v1.txt")
    todo = [q for q, s in scores.items() if s.get("answerable") and s.get("refused") is False and q not in done]
    print(f"Answer relevancy + context precision: {len(todo)} answers to judge ({len(done)} done), judge "
          f"{JUDGE_MODEL} at {OLLAMA_URL}", flush=True)
    with open(base + ".quality.jsonl", "a", encoding="utf-8") as f:
        for qid in todo:
            row, t0 = answers[qid], time.perf_counter()
            out = {"question_id": qid, "scored_by": "ksl_assistant.evaluation.benchmark.quality"}
            out.update(judge_relevancy(row["question"], row["answer"], rel_rules, system_prompt))
            out.update(judge_context(row["question"], refs.get(qid, ""), row.get("contexts") or [], ctx_rules,
                                     system_prompt))
            out["scoring_seconds"] = round(time.perf_counter() - t0, 1)
            f.write(json.dumps(out, ensure_ascii=False) + "\n")
            f.flush()
            print(f"{qid:>7}  relevancy={out['answer_relevancy']}  context precision={out['context_precision']}",
                  flush=True)


if __name__ == "__main__":
    main()
