"""Security and feedback report from the chatbot's logs: what visitors tried, what the checks caught, and how
they rated the answers.

    python -m ksl_assistant.observability.security_report                 # the last 7 days
    python -m ksl_assistant.observability.security_report --days 30 --out logs/security_report.md

One toxic or odd question on its own means little; a pattern does (many injection-like questions in a day, many
rate-limited requests, a prompt leak). This report shows those counts per day, so a KSL person can read it weekly.

Reads (KSL_LOG_DIR, default logs/chatbot):
  - chat_<date>.jsonl      every answered question; secrets were removed when written; "flags" holds what the
                           checks did: injection_like, prompt_leak, secret_removed, link_removed
  - security_<date>.jsonl  requests refused before the model: rate_limited, queue_full, too_large
  - feedback_<date>.jsonl  thumbs up / down on answers (request ID, rating, optional comment)
Writes a short Markdown report (printed, and saved with --out).

Libraries: argparse, collections, datetime, json, os (built in).
"""
import argparse
import collections
import datetime
import json
import os
import statistics
from pathlib import Path

FLAGS = ["injection_like", "hidden_text_removed", "prompt_leak", "secret_removed", "address_removed", "link_removed"]
EVENTS = ["rate_limited", "queue_full", "too_large"]


def _read(path: Path) -> list[dict]:
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            pass
    return rows


def report(log_dir: Path, days: int, today: datetime.date = None) -> str:
    today = today or datetime.date.today()
    dates = [today - datetime.timedelta(days=i) for i in range(days - 1, -1, -1)]
    per_day, examples, tok_in, tok_out = {}, collections.defaultdict(list), [], []
    for d in dates:
        c = collections.Counter()
        chat, sec = log_dir / f"chat_{d.isoformat()}.jsonl", log_dir / f"security_{d.isoformat()}.jsonl"
        for row in _read(chat) if chat.is_file() else []:
            c["questions"] += 1
            c["refusals"] += row.get("kind") == "refusal"
            c["cached"] += bool(row.get("cached"))
            if row.get("tokens_in") is not None:          # model calls only (not saved or cached answers)
                tok_in.append(int(row["tokens_in"]))
                tok_out.append(int(row.get("tokens_out") or 0))
            for f in row.get("flags") or []:
                c[f] += 1
                if f in ("injection_like", "prompt_leak") and len(examples[f]) < 10:
                    examples[f].append(f"{d} · {row.get('request_id', '')} · {str(row.get('question', ''))[:120]}")
        for row in _read(sec) if sec.is_file() else []:
            c[row.get("event", "other")] += 1
        fb = log_dir / f"feedback_{d.isoformat()}.jsonl"
        for row in _read(fb) if fb.is_file() else []:
            c["thumbs_" + row.get("rating", "")] += 1
            if row.get("rating") == "down" and len(examples["thumbs_down"]) < 20:
                examples["thumbs_down"].append(f"{d} · {row.get('request_id', '')} · {row.get('comment') or '(no comment)'}")
        per_day[d] = c

    total = sum(per_day.values(), collections.Counter())
    cols = ["questions", "cached", "refusals", "thumbs_up", "thumbs_down"] + FLAGS + EVENTS
    out = [f"# KSL Assistant security report, {dates[0]} to {dates[-1]}", "",
           "| Day | " + " | ".join(c.replace("_", " ") for c in cols) + " |",
           "|---|" + "---|" * len(cols)]
    for d in dates:
        out.append(f"| {d} | " + " | ".join(str(per_day[d][c]) for c in cols) + " |")
    out.append("| **Total** | " + " | ".join(f"**{total[c]}**" for c in cols) + " |")

    if tok_in:
        out += ["", "## Tokens (what the model read and wrote, for the cost)", "",
                f"- {len(tok_in)} answers made by the model: {sum(tok_in):,} tokens in, {sum(tok_out):,} out",
                f"- per answer (median): {statistics.median(tok_in):,.0f} in, {statistics.median(tok_out):,.0f} out",
                f"- answered from the cache, without the model: {total['cached']}"]

    out += ["", "## What needs a look"]
    worry = []
    if total["prompt_leak"]:
        worry.append(f"- {total['prompt_leak']} answers repeated the instructions and were replaced: read the "
                     "examples below and the full log lines (same request ID).")
    if total["secret_removed"]:
        worry.append(f"- {total['secret_removed']} answers contained a key or token, removed before showing: find it "
                     "in the docs and delete it there.")
    busiest = max(dates, key=lambda d: per_day[d]["injection_like"])
    if per_day[busiest]["injection_like"] >= 5:
        worry.append(f"- {per_day[busiest]['injection_like']} injection-like questions on {busiest}: someone may be "
                     "probing the assistant. The checks held unless a prompt leak is listed above.")
    if total["rate_limited"] >= 50 or total["queue_full"] >= 20:
        worry.append(f"- {total['rate_limited']} rate-limited and {total['queue_full']} queue-full requests: heavy "
                     "use or a flood; check the proxy logs for the source.")
    out += worry or ["- Nothing unusual."]
    for f in ("thumbs_down", "prompt_leak", "injection_like"):
        if examples[f]:
            what = "comment (find the question in chat_<date>.jsonl by its request ID)" if f == "thumbs_down" \
                else "question"
            out += ["", f"## Examples: {f.replace('_', ' ')} (day · request ID · {what})"] + \
                   [f"- {e}" for e in examples[f]]
    return "\n".join(out) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser(description="Security report from the chatbot's logs.")
    ap.add_argument("--days", type=int, default=7)
    ap.add_argument("--log-dir", default=os.environ.get("KSL_LOG_DIR", "logs/chatbot"))
    ap.add_argument("--out", default="", help="also save the report here")
    args = ap.parse_args()
    text = report(Path(args.log_dir), args.days)
    print(text)
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
