"""Monthly build of the popular questions and their ready answers, for KSL to review.

    python -m ksl_assistant.insights.faq_build --api http://127.0.0.1:8000          # last month
    python -m ksl_assistant.insights.faq_build --api http://127.0.0.1:8000 --month 2027-01

Needs the running chatbot and KSL_ADMIN_TOKEN (the same value the chatbot has). Steps:
  1. find last month's most asked questions in the logs (popular_questions.py: answered questions only, similar
     wordings grouped, at least --min-count times);
  2. add the starter questions ("New here?", configured in the chatbot);
  3. ask the running chatbot each question with the admin key, so the answers come from the current docs and model
     (admin questions are not logged and skip the rate limit);
  4. write data/faq/review.json (KSL_FAQ_REVIEW_FILE) for the review page /admin/faq;
  5. email KSL that a draft is waiting, when a mail server is set (KSL_SMTP_HOST, KSL_NOTIFY_TO); the review page
     shows a banner either way.
Nothing goes live here: only "Save approved" on the review page changes what visitors see.

Run it on the 1st of each month (cron on the KSL server, see docs/deploy.md).

Libraries: argparse, concurrent.futures, datetime, json, os, re, smtplib, time, urllib (built in).
"""
import argparse
import datetime
import json
import os
import re
import smtplib
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from email.message import EmailMessage
from pathlib import Path

from ..api.faq import clean, write_json
from . import popular_questions as pq

ROOT = Path(os.environ.get("KSL_HOME", ".")).resolve()


def ask(api: str, token: str, question: str, timeout: int = 300) -> dict:
    req = urllib.request.Request(api.rstrip("/") + "/chat", method="POST",
                                 data=json.dumps({"message": question, "history": [], "greet": False}).encode(),
                                 headers={"Content-Type": "application/json", "X-KSL-Admin": token})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def without_sources(answer: str) -> str:
    """The stored answer without the model's own "Source(s):" lines: the source cards show them."""
    m = re.search(r"\n\s*\**sources?\**\s*:", answer or "", flags=re.I)
    return (answer[:m.start()] if m else answer or "").strip()


def starters(api: str) -> list:
    with urllib.request.urlopen(api.rstrip("/") + "/faq", timeout=30) as r:
        return json.loads(r.read()).get("starters", [])


def build(api: str, token: str, month: str, log_dir: Path, top: int = 8, min_count: int = 2,
          method: str = "embed", pause: float = 1.0, asker=None, starter_list=None, progress=None,
          workers: int = 4) -> dict:
    """asker(question) -> the /chat reply as a dict; by default over HTTP to the running chatbot. The review page's
    "Make a new draft now" button passes the chatbot's own function instead (no HTTP, same answers)."""
    asker = asker or (lambda q: ask(api, token, q))
    questions = pq.read_questions(log_dir, month)
    popular = pq.make_draft(questions, month, method, top, min_count)["details"] if questions else []
    todo = [{"question": d["question"], "kind": "popular", "asked": d["asked"]} for d in popular]
    seen = {t["question"].lower() for t in todo}
    todo += [{"question": q, "kind": "starter", "asked": 0}
             for q in (starter_list if starter_list is not None else starters(api)) if q.lower() not in seen]
    def one(t):
        try:
            j = asker(t["question"])
        except Exception as e:                       # noqa: BLE001 - recorded in the draft, the run goes on
            return {**t, "status": f"error: {e}", "answer": "", "approved": False}
        full = j.get("kind") == "answer"
        if pause:
            time.sleep(pause)
        return {**t, "question": clean(t["question"]), "answer": without_sources(j.get("reply", "")) if full else "",
                "status": "answered" if full else "no_answer",
                "system": j.get("system", ""), "sources": j.get("sources", []), "pages": j.get("pages", []),
                "chunk_keys": j.get("chunk_keys", []), "approved": False}

    # several questions at once (vLLM answers them in parallel); the draft keeps the original order
    entries, done = [None] * len(todo), 0
    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        futures = {pool.submit(one, t): i for i, t in enumerate(todo)}
        if progress:
            progress(0, len(todo))
        for f in as_completed(futures):
            entries[futures[f]] = f.result()
            done += 1
            if progress:
                progress(done, len(todo))
    return {"month": month, "created": datetime.datetime.now().isoformat(timespec="seconds"),
            "total_questions": len(questions), "entries": entries}


def notify(month: str, n: int, link: str) -> bool:
    """Email KSL that a draft is waiting, when a mail server is set. Returns whether an email was sent."""
    host, to = os.environ.get("KSL_SMTP_HOST", ""), os.environ.get("KSL_NOTIFY_TO", "")
    if not host or not to:
        return False
    msg = EmailMessage()
    msg["Subject"] = f"KSL Assistant: popular questions for {month} are ready for review"
    msg["From"] = os.environ.get("KSL_NOTIFY_FROM", "ksl-assistant@kaust.edu.sa")
    msg["To"] = to
    msg.set_content(f"{n} questions with fresh answers are waiting for review.\n\nOpen: {link}\n\n"
                    "Nothing is shown in the chat until they are approved and saved on that page.")
    with smtplib.SMTP(host, int(os.environ.get("KSL_SMTP_PORT", "25")), timeout=30) as s:
        s.send_message(msg)
    return True


def main():
    ap = argparse.ArgumentParser(description="Monthly draft of popular questions with fresh answers.")
    ap.add_argument("--api", default=os.environ.get("KSL_API", "http://127.0.0.1:8000"), help="the running chatbot")
    ap.add_argument("--month", default=pq.last_month())
    ap.add_argument("--log-dir", default=os.environ.get("KSL_LOG_DIR", str(ROOT / "logs" / "chatbot")))
    ap.add_argument("--out", default=os.environ.get("KSL_FAQ_REVIEW_FILE", str(ROOT / "data" / "faq" / "review.json")))
    ap.add_argument("--top", type=int, default=8)
    ap.add_argument("--min-count", type=int, default=2)
    ap.add_argument("--method", choices=["embed", "words"], default="embed")
    ap.add_argument("--review-link", default=os.environ.get("KSL_REVIEW_LINK", "https://<chatbot address>/admin/faq"))
    args = ap.parse_args()
    token = os.environ.get("KSL_ADMIN_TOKEN", "")
    if not token:
        raise SystemExit("Set KSL_ADMIN_TOKEN (the same value the chatbot uses).")
    draft = build(args.api, token, args.month, Path(args.log_dir), args.top, args.min_count, args.method)
    write_json(Path(args.out), draft)
    ok = sum(e["status"] == "answered" for e in draft["entries"])
    print(f"{len(draft['entries'])} questions ({ok} answered) for {args.month} -> {args.out}")
    for e in draft["entries"]:
        print(f"  {e['kind']:8} {e.get('asked', 0):4}  {e['status']:10} {e['question']}")
    if notify(args.month, len(draft["entries"]), args.review_link):
        print("KSL was emailed.")
    else:
        print("No mail server set (KSL_SMTP_HOST, KSL_NOTIFY_TO): the review page shows a banner.")


if __name__ == "__main__":
    main()
