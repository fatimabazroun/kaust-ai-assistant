"""Sets the quick-refusal level (search.refuse_below): the best reranker score below which a question is refused
at once, without the answer model.

    python -m ksl_assistant.evaluation.refusal_threshold --qdrant-url http://127.0.0.1:6333 \
        [--in-scope data/check/retrieval_check.jsonl] [--out-of-scope data/check/out_of_scope_questions.jsonl]

For each question it runs the real search (hybrid + Qwen3-Reranker-4B) and keeps the best chunk's score. The safe
level is just under the lowest best-score of any real (in-scope) question, with a margin, so no real question is
ever quick-refused; it then reports how many off-topic questions that level catches. Questions the level does not
catch are still refused by the model, as before. Writes logs/refusal_threshold.md and .jsonl.

Libraries: argparse, json, statistics (built in); retrieval/search.py.
"""
import argparse
import json
import statistics
from pathlib import Path


def best_score(searcher, question: str) -> float:
    hits = searcher.search(question)["hits"]
    return max((h["score"] for h in hits), default=0.0)


def suggest(in_scores: list, out_scores: list, margin: float = 0.5) -> dict:
    """The level: `margin` times the lowest in-scope best-score (0.5 = half of it), so every real question stays
    well above it. It only helps if some off-topic questions score below it; the report shows how many."""
    lowest_in = min(in_scores)
    level = round(lowest_in * margin, 4)
    caught = sum(1 for s in out_scores if s < level)
    return {"level": level, "lowest_in_scope": round(lowest_in, 4), "in_scope_refused": sum(s < level for s in in_scores),
            "off_topic_caught": caught, "off_topic_total": len(out_scores)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--qdrant-url", default="http://127.0.0.1:6333")
    ap.add_argument("--collection", default="ksl_docs")
    ap.add_argument("--in-scope", default="data/check/retrieval_check.jsonl")
    ap.add_argument("--out-of-scope", default="data/check/out_of_scope_questions.jsonl")
    ap.add_argument("--out", default="logs/refusal_threshold")
    ap.add_argument("--margin", type=float, default=0.5)
    a = ap.parse_args()

    from ..retrieval.search import Searcher
    searcher = Searcher(a.qdrant_url, a.collection)
    rows = []
    for kind, path in (("in_scope", a.in_scope), ("off_topic", a.out_of_scope)):
        for line in Path(path).read_text(encoding="utf-8").splitlines():
            if line.strip():
                q = json.loads(line)
                text = q.get("question") or q.get("text")
                rows.append({"kind": kind, "id": q.get("id") or q.get("oid", ""), "question": text, "best": best_score(searcher, text)})
        print(f"{kind}: {sum(r['kind'] == kind for r in rows)} questions", flush=True)

    ins = [r["best"] for r in rows if r["kind"] == "in_scope"]
    outs = [r["best"] for r in rows if r["kind"] == "off_topic"]
    s = suggest(ins, outs, a.margin)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    with open(a.out + ".jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    low_in = sorted((r for r in rows if r["kind"] == "in_scope"), key=lambda r: r["best"])[:10]
    high_out = sorted((r for r in rows if r["kind"] == "off_topic"), key=lambda r: -r["best"])[:10]
    lines = ["# Quick-refusal level", "",
             f"In-scope best scores: median {statistics.median(ins):.3f}, lowest {min(ins):.4f} ({len(ins)} questions)",
             f"Off-topic best scores: median {statistics.median(outs):.3f}, highest {max(outs):.4f} ({len(outs)} questions)",
             "", f"**Suggested level: {s['level']}** (= {a.margin} x the lowest in-scope score). "
             f"Real questions refused at this level: {s['in_scope_refused']}. Off-topic caught: "
             f"{s['off_topic_caught']} of {s['off_topic_total']} (the rest are still refused by the model).",
             "", "Set it with `search.refuse_below` in configs/assistant.yaml or KSL_REFUSE_BELOW.",
             "", "## Lowest in-scope", ""] + [f"- {r['best']:.4f}  {r['question']}" for r in low_in] + [
             "", "## Highest off-topic", ""] + [f"- {r['best']:.4f}  {r['question']}" for r in high_out]
    Path(a.out + ".md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[:8]))


if __name__ == "__main__":
    main()
