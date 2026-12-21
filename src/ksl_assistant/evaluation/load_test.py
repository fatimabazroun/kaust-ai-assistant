"""Load test: how the running chatbot copes with many users at once.

    python -m ksl_assistant.evaluation.load_test --api http://<node>:<port> --users 1,4,8,16,32,64

Needs the running chatbot (scripts/slurm/serve_chatbot.sbatch) and its KSL_ADMIN_TOKEN (printed in the job log), so
the test questions skip the per-visitor rate limit and are not written to the chat logs (they must not count as
popular). Everything else is exactly what visitors get: the same streaming endpoint, the same queue and slots.

For each number of users, that many simulated users start together; each one asks --per-user benchmark questions
one after another (no pause: the worst case, real people read and type in between). Per question it records:
  - status          ok, busy (the waiting line was full), rate_limited, error
  - first_word_s    seconds until the first words of the answer appear (what a visitor feels)
  - total_s         seconds until the answer is complete
  - waited          whether the widget would have shown "Lots of questions right now" (no free slot)
Then one line per level: median and slow-case (p95: 95% of visitors waited less) times, % that waited, answers per
minute, and goodput: the share of questions whose first words appeared within GOODPUT_S seconds (10), out of all
questions asked (busy and errors count as missed).

Writes results/load_test_<date-time>.md (the table) and .csv (every question). Questions: the 200 benchmark
questions (data/benchmark/benchmark_questions.csv), shuffled with a fixed seed so runs are comparable.

Libraries: argparse, csv, json, os, random, statistics, threading, time, urllib (built in): runs with the login
node's own Python, no installs.
"""
import argparse
import csv
import datetime
import json
import os
import random
import statistics
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(os.environ.get("KSL_HOME", ".")).resolve()


def ask_stream(api: str, token: str, question: str, timeout: int = 600) -> dict:
    """One question through /chat/stream, timed like the widget sees it."""
    t0 = time.perf_counter()
    out = {"status": "error", "first_word_s": None, "total_s": None, "waited": False, "kind": ""}
    req = urllib.request.Request(api.rstrip("/") + "/chat/stream", method="POST",
                                 data=json.dumps({"message": question, "history": [], "greet": False}).encode(),
                                 headers={"Content-Type": "application/json", "X-KSL-Admin": token})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            event = None
            for raw in r:
                line = raw.decode("utf-8", "replace").rstrip("\n")
                if line.startswith("event:"):
                    event = line[6:].strip()
                elif line.startswith("data:") and event:
                    data = json.loads(line[5:].strip() or "{}")
                    if event == "stage" and data.get("stage") == "waiting":
                        out["waited"] = True
                    elif event == "delta" and out["first_word_s"] is None:
                        out["first_word_s"] = time.perf_counter() - t0
                    elif event == "done":
                        out.update(status="ok", kind=data.get("kind", ""))
                        if out["first_word_s"] is None:              # quick refusals arrive in one piece
                            out["first_word_s"] = time.perf_counter() - t0
                    elif event == "error":
                        busy = "busy" in str(data.get("detail", "")).lower()
                        out["status"] = "busy" if busy else "error"
                    event = None
    except urllib.error.HTTPError as e:
        out["status"] = {429: "rate_limited", 503: "busy"}.get(e.code, f"http_{e.code}")
    except Exception as e:                                           # noqa: BLE001 - counted as an error
        out["status"] = f"error: {type(e).__name__}"
    out["total_s"] = time.perf_counter() - t0
    return out


GOODPUT_S = 10.0     # first words within this many seconds: a good experience (goodput)


def pct(xs, q):
    """The q-th percentile (nearest rank): pct(xs, 95) = the time 95% of the questions stayed under."""
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(q / 100 * (len(xs) - 1))))] if xs else None


def run_level(api, token, questions, users, per_user, start):
    results, lock = [], threading.Lock()

    def user(i):
        for k in range(per_user):
            q = questions[(start + i * per_user + k) % len(questions)]
            r = ask_stream(api, token, q)
            r.update(users=users, user=i, question=q)
            with lock:
                results.append(r)

    t0 = time.perf_counter()
    threads = [threading.Thread(target=user, args=(i,), daemon=True) for i in range(users)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return results, time.perf_counter() - t0


def summary(users, results, wall):
    ok = [r for r in results if r["status"] == "ok"]
    fw = [r["first_word_s"] for r in ok if r["first_word_s"] is not None]
    tot = [r["total_s"] for r in ok]
    f = lambda x: "–" if x is None else f"{x:.1f}"                     # noqa: E731
    return {"users": users, "questions": len(results), "ok": len(ok),
            "busy": sum(r["status"] == "busy" for r in results),
            "errors": sum(r["status"] not in ("ok", "busy") for r in results),
            "first_word_median": f(statistics.median(fw) if fw else None), "first_word_p95": f(pct(fw, 95)),
            "total_median": f(statistics.median(tot) if tot else None), "total_p95": f(pct(tot, 95)),
            "waited_pct": f"{100 * sum(r['waited'] for r in ok) / max(1, len(ok)):.0f}%",
            "goodput_pct": f"{100 * sum(x <= GOODPUT_S for x in fw) / max(1, len(results)):.0f}%",
            "answers_per_min": f"{60 * len(ok) / wall:.1f}" if wall else "–"}


COLS = ["users", "questions", "ok", "busy", "errors", "first_word_median", "first_word_p95", "total_median",
        "total_p95", "waited_pct", "goodput_pct", "answers_per_min"]
HEAD = ["Users at once", "Questions", "OK", "Busy", "Errors", "First words (median s)", "First words (p95 s)",
        "Full answer (median s)", "Full answer (p95 s)", "Had to wait", f"First words within {GOODPUT_S:.0f} s",
        "Answers per minute"]


def load_questions(path: str) -> list:
    with open(path, newline="", encoding="utf-8") as f:
        questions = [row["question"] for row in csv.DictReader(f) if row.get("question")]
    random.Random(7).shuffle(questions)
    return questions


def run_levels(api, token, questions, levels, per_user, say=print):
    """Every level in turn. Returns (one summary per level, every question's result)."""
    rows, table, start = [], [], 0
    for users in levels:
        say(f"  {users} users at once ...")
        results, wall = run_level(api, token, questions, users, per_user, start)
        start += users * per_user
        rows += results
        s = summary(users, results, wall)
        table.append(s)
        say(f"    ok {s['ok']}/{s['questions']}, busy {s['busy']}, errors {s['errors']}; first words "
            f"{s['first_word_median']} s (p95 {s['first_word_p95']}), full answer {s['total_median']} s "
            f"(p95 {s['total_p95']}); waited {s['waited_pct']}; within {GOODPUT_S:.0f} s {s['goodput_pct']}; "
            f"{s['answers_per_min']} answers/min")
    return table, rows


def table_md(table) -> list:
    return (["| " + " | ".join(HEAD) + " |", "|" + "---|" * len(HEAD)] +
            ["| " + " | ".join(str(s[c]) for c in COLS) + " |" for s in table])


def main():
    ap = argparse.ArgumentParser(description="Load test of the running chatbot.")
    ap.add_argument("--api", required=True, help="the chatbot, e.g. http://gpu201-23-r:36023 (from the job log)")
    ap.add_argument("--users", default="1,4,8,16,32,64", help="numbers of users at once, comma-separated")
    ap.add_argument("--per-user", type=int, default=3, help="questions each user asks, one after another")
    ap.add_argument("--questions", default=str(ROOT / "data" / "benchmark" / "benchmark_questions.csv"))
    ap.add_argument("--out", default=str(ROOT / "results"))
    ap.add_argument("--label", default="", help="a name for this setup, in the file name (e.g. 1gpu, 2gpu)")
    ap.add_argument("--setup", default="", help="one line describing the setup, written in the report")
    args = ap.parse_args()
    token = os.environ.get("KSL_ADMIN_TOKEN", "")
    if not token:
        raise SystemExit("Set KSL_ADMIN_TOKEN to the admin key from the chatbot job's log.")
    questions = load_questions(args.questions)

    levels = [int(x) for x in args.users.split(",") if x.strip()]
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M")
    name = f"load_test_{args.label}_{stamp}" if args.label else f"load_test_{stamp}"
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    print(f"Load test of {args.api}: {args.per_user} questions per user, levels {levels}")
    table, rows = run_levels(args.api, token, questions, levels, args.per_user, say=lambda m: print(m, flush=True))
    md = [f"# Load test{' (' + args.label + ')' if args.label else ''}, {stamp}", "",
          f"Chatbot: {args.api} · {args.per_user} questions per user, asked back to back (no reading time) · "
          "benchmark questions", ""] + ([f"Setup: {args.setup}", ""] if args.setup else []) + table_md(table)
    (out_dir / f"{name}.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    with open(out_dir / f"{name}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["users", "user", "status", "kind", "waited", "first_word_s", "total_s",
                                          "question"])
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k) for k in w.fieldnames})
    print("\n" + "\n".join(md))
    print(f"\nSaved: {out_dir}/{name}.md and .csv")


if __name__ == "__main__":
    main()
