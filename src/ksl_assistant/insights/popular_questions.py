"""Draft of the "Popular this month" questions, from the chatbot's review logs.

    python -m ksl_assistant.insights.popular_questions --month 2027-01                 # default: last month
    python -m ksl_assistant.insights.popular_questions --month 2027-01 --method words  # no model (quick)

What it does:
  1. reads logs/chatbot/chat_<date>.jsonl for that month (KSL_LOG_DIR); secrets were already removed when written;
  2. keeps questions the bot answered (not refusals, not partial answers, not flagged), using the standalone
     search question, so "and on Shaheen?" counts as the full question it stood for;
  3. groups questions that mean the same thing (Granite embeddings, the search's own model; or shared words);
  4. writes data/faq/faq_draft_<month>.json: the most asked groups, each with one clean question, how often it
     was asked and up to 5 examples. A KSL person reads it, edits the questions (no names, project IDs, job IDs or
     anything personal), deletes what should not be shown, sets "approved": true and saves it as data/faq/faq.json.
     Only that approved file is shown in the widget, and the examples are never sent to the widget.

Libraries: argparse, collections, datetime, json, os, re (built in); sentence-transformers (only for --method embed).
"""
import argparse
import collections
import datetime
import json
import os
import re
from pathlib import Path

from ..retrieval.hybrid import EMBED_MODEL      # the search's own embedding model

ROOT = Path(os.environ.get("KSL_HOME", ".")).resolve()
STOP = set("a an the i my me to do does how can what where which is are on in of for and or with it be".split())


def last_month(today=None) -> str:
    first = (today or datetime.date.today()).replace(day=1)
    return (first - datetime.timedelta(days=1)).strftime("%Y-%m")


def read_questions(log_dir: Path, month: str) -> list:
    out = []
    for f in sorted(log_dir.glob(f"chat_{month}-*.jsonl")):
        for line in f.read_text(encoding="utf-8").splitlines():
            try:
                e = json.loads(line)
            except ValueError:
                continue
            if e.get("kind") != "answer" or e.get("flags"):
                continue
            q = (e.get("search_question") or e.get("question") or "").strip()
            if 5 <= len(q) <= 300:
                out.append(re.sub(r"\s+", " ", q))
    return out


def _words(q: str) -> set:
    return {w for w in re.findall(r"[a-z0-9]+", q.lower()) if w not in STOP}


def group_by_words(questions: list, threshold: float = 0.6) -> list:
    groups = []
    for q in questions:
        w = _words(q)
        for g in groups:
            union = w | g["words"]
            if union and len(w & g["words"]) / len(union) >= threshold:
                g["items"].append(q)
                break
        else:
            groups.append({"words": w, "items": [q]})
    return [g["items"] for g in groups]


def group_by_embedding(questions: list, threshold: float = 0.85) -> list:
    from sentence_transformers import SentenceTransformer
    model = SentenceTransformer(EMBED_MODEL)
    enc = getattr(model, "encode_query", None) or model.encode
    vecs = enc(questions, normalize_embeddings=True, convert_to_numpy=True)
    groups = []                                    # [centre vector, items]
    for q, v in zip(questions, vecs):
        best, best_sim = None, threshold
        for g in groups:
            sim = float(v @ g[0])
            if sim >= best_sim:
                best, best_sim = g, sim
        if best is None:
            groups.append([v, [q]])
        else:
            best[1].append(q)
    return [g[1] for g in groups]


def representative(items: list) -> str:
    """The wording asked most often; on a tie, the shortest."""
    counts = collections.Counter(i.strip().rstrip("?") + "?" for i in items)
    return sorted(counts.items(), key=lambda kv: (-kv[1], len(kv[0])))[0][0]


def make_draft(questions: list, month: str, method: str = "embed", top: int = 8, min_count: int = 2) -> dict:
    groups = group_by_embedding(questions) if method == "embed" else group_by_words(questions)
    groups = sorted((g for g in groups if len(g) >= min_count), key=len, reverse=True)[:top]
    details = [{"question": representative(g), "asked": len(g), "examples": list(dict.fromkeys(g))[:5]}
               for g in groups]
    return {"month": month, "approved": False,
            "how_to_approve": "Edit the questions below (clean, general wording; nothing personal), remove any that "
                              "should not be shown, set approved to true, and save this file as data/faq/faq.json.",
            "questions": [d["question"] for d in details],
            "details": details,
            "total_questions": len(questions)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--month", default=last_month(), help="YYYY-MM (default: last month)")
    ap.add_argument("--log-dir", default=os.environ.get("KSL_LOG_DIR", str(ROOT / "logs" / "chatbot")))
    ap.add_argument("--method", choices=["embed", "words"], default="embed")
    ap.add_argument("--top", type=int, default=8)
    ap.add_argument("--min-count", type=int, default=2, help="a question must be asked at least this often")
    ap.add_argument("--out-dir", default=str(ROOT / "data" / "faq"))
    args = ap.parse_args()

    questions = read_questions(Path(args.log_dir), args.month)
    draft = make_draft(questions, args.month, args.method, args.top, args.min_count)
    out = Path(args.out_dir) / f"faq_draft_{args.month}.json"
    if out.exists():
        raise SystemExit(f"STOP: {out} already exists (nothing is overwritten)")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(draft, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(questions)} answered questions in {args.month}; {len(draft['questions'])} popular groups")
    for d in draft["details"]:
        print(f"  {d['asked']:4d}  {d['question']}")
    print(f"Wrote {out}. A KSL person checks it, sets \"approved\": true and saves it as data/faq/faq.json.")


if __name__ == "__main__":
    main()
