"""Step 1 of the benchmark: the 200 benchmark questions through the real chatbot flow (rag/graph.py: search,
quick refusal, the answer model), one question at a time, no conversation history.

    python -m evaluation.benchmark.answer --run vllm_scope [--limit 5]

Uses the same settings as the chatbot (configs/assistant.yaml + environment): KSL_BACKEND (hf | vllm),
KSL_SYSTEM_PROMPT (which instructions), KSL_REFUSE_BELOW, the Qdrant collection. Writes
results/benchmark/<run>/<run>.jsonl in exactly the format the experiments' judges read (question_id, answerable,
answer, contexts, chunk_ids, status ...), plus timing. Resumable: questions already answered are skipped.

The answer is the model's own answer (what the judges scored in every earlier experiment), without the parts the
app adds for visitors ("Hi!", helpdesk line, email tips).

Libraries: argparse, csv, json, time (built in); the chatbot's own modules.
"""
import argparse
import csv
import json
import os
import time
from pathlib import Path

OLD_FALLBACK = "I don't have enough information in the KSL documentation to answer this."   # marks out-of-scope
QUESTIONS = Path(os.environ.get("KSL_HOME", ".")) / "data" / "benchmark" / "benchmark_questions.csv"


def load_questions(path=QUESTIONS) -> list:
    with open(path, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        r["answerable"] = r["reference_answer"].strip() != OLD_FALLBACK   # as in the experiments
    return rows


def answer_row(q: dict, state: dict, seconds: float, settings, label: str) -> dict:
    from ksl_assistant.rag.postprocess import REFUSAL
    hits = state["search"].get("hits") or []
    answer = (state.get("answer") or "").strip()
    timing = state.get("timing", {})
    return {
        "question_id": q["question_id"], "question_type": q.get("persona") or q["question_id"].split("_")[0],
        "answerable": q["answerable"], "question": q["question"], "model": label,
        "reasoning": "disabled", "k": len(hits), "answer": answer, "status": "length" if state.get("truncated") else "ok",
        "exact_fallback": answer == REFUSAL, "quick_refusal": bool(state.get("quick_refusal")),
        "chunk_ids": [h.get("key") for h in hits], "contexts": [h.get("text", "") for h in hits],
        "rerank_scores": [h.get("score") for h in hits],
        "backend": settings.backend, "system_prompt": settings.system_prompt, "refuse_below": settings.refuse_below,
        "search_ms": timing.get("search_ms"), "generation_ms": timing.get("generation_ms"),
        "tokens_in": timing.get("tokens_in"), "tokens_out": timing.get("tokens_out"),
        "end_to_end_ms": round(seconds * 1000),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True, help="a name for this run, e.g. vllm_scope (the output folder)")
    ap.add_argument("--limit", type=int, default=0, help="only the first N questions (a quick test)")
    ap.add_argument("--out-dir", default="results/benchmark")
    a = ap.parse_args()

    from ksl_assistant.api.settings import Settings
    from ksl_assistant.rag.assistant import Assistant
    from ksl_assistant.rag.graph import build_graph
    s = Settings.load()
    out_dir = Path(a.out_dir) / a.run
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{a.run}.jsonl"
    done = set()
    if out.exists():
        done = {json.loads(line)["question_id"] for line in out.read_text().splitlines() if line.strip()}
    questions = load_questions()[: a.limit or None]
    print(f"Run {a.run}: backend {s.backend}, instructions {s.system_prompt}, quick refusal {s.refuse_below}; "
          f"{len(questions)} questions, {len(done)} already answered", flush=True)

    run = build_graph(Assistant(s))
    with open(out, "a", encoding="utf-8") as f:
        for i, q in enumerate(questions, 1):
            if q["question_id"] in done:
                continue
            t0 = time.perf_counter()
            state = run(q["question"], [])
            row = answer_row(q, state, time.perf_counter() - t0, s, a.run)
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
            f.flush()
            print(f"[{i}/{len(questions)}] {q['question_id']:>7} {row['end_to_end_ms'] / 1000:5.1f}s "
                  f"{'quick-refused' if row['quick_refusal'] else ('refused' if row['exact_fallback'] else 'answered')}",
                  flush=True)
    (out_dir / "settings.json").write_text(json.dumps(
        {"backend": s.backend, "model": s.vllm_model if s.backend == "vllm" else s.model,
         "system_prompt": s.system_prompt, "refuse_below": s.refuse_below, "collection": s.collection,
         "top_k": s.top_k, "candidates": s.candidates}, indent=2))
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
