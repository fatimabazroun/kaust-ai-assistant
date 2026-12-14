"""Retrieval check for the automatic update: does a new index still find the right pages?

For each check question we know the documentation page(s) it is about (its source links, separated by ";"). The score is the share of
questions whose page is among the top 5 chunks found. No judge model is needed, so the check runs on the chatbot's
own GPU in a few minutes. Questions whose page no longer exists in the new docs (renamed or removed) are left out
and counted, so a moved page does not look like a search failure.

The questions (data/check/retrieval_check.jsonl) are a fixed sample of the 200 benchmark questions and the checked
training questions, each with its page. Build it once:
    python -m ksl_assistant.evaluation.retrieval_check --make-questions \
        --benchmark <experiments>/data/qa_pairs/benchmark_questions.csv \
        --training <experiments>/data/training/questions_v2.jsonl

Libraries: csv, json, random (built in).
"""
import argparse
import csv
import json
import random


def page_of(url: str) -> str:
    """docs.hpc.kaust.edu.sa/a/b.html#part -> a/b (the page, without the section anchor)."""
    path = (url or "").split("#")[0].split("docs.hpc.kaust.edu.sa/")[-1]
    return path[:-5] if path.endswith(".html") else path.rstrip("/")


def check(search, questions: list, collection: str, pages_available: set, k: int = 5) -> dict:
    """`search(question, k, collection)` -> {"hits": [{"url"...}]}. Returns the score and the details."""
    found = skipped = 0
    misses = []
    for q in questions:
        pages = {page_of(u) for u in q["source_url"].split(";") if u.strip()} & pages_available
        if not pages:                                 # every page of this question is gone from the docs
            skipped += 1
            continue
        got = {page_of(h.get("url", "")) for h in search(q["question"], k=k, collection=collection)["hits"]}
        if pages & got:                               # any of its pages counts
            found += 1
        else:
            misses.append(q["id"])
    used = len(questions) - skipped
    return {"score": round(found / used, 4) if used else 0.0, "found": found, "questions": used,
            "skipped_missing_page": skipped, "misses": misses}


def make_questions(benchmark: str, training: str, out: str, n_training: int = 150, seed: int = 7) -> int:
    rows = []
    with open(benchmark, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r.get("source_url"):
                rows.append({"id": r["question_id"], "question": r["question"], "source_url": r["source_url"]})
    with open(training, encoding="utf-8") as f:
        train = [json.loads(line) for line in f if line.strip()]
    train = [t for t in train if t.get("source_url") and t.get("realistic", "True") in ("True", True)]
    random.Random(seed).shuffle(train)
    for t in train[:n_training]:
        rows.append({"id": t["qid"], "question": t.get("question_user") or t["question"], "source_url": t["source_url"]})
    with open(out, "w", encoding="utf-8") as f:
        f.write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
    return len(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--make-questions", action="store_true")
    ap.add_argument("--benchmark")
    ap.add_argument("--training")
    ap.add_argument("--out", default="data/check/retrieval_check.jsonl")
    args = ap.parse_args()
    if args.make_questions:
        print(f"{make_questions(args.benchmark, args.training, args.out)} questions -> {args.out}")


if __name__ == "__main__":
    main()
