"""Sends a few test questions to a running chatbot service and writes the replies to a markdown file.
Works against any running copy: python evaluation/smoke_test.py --url http://localhost:8000 --out logs/smoke.md
[--oos data/check/out_of_scope_questions.jsonl] (each of those 40 questions should be refused).

Libraries: argparse, json, time, urllib (all built into Python; no extra installs).
"""
import argparse
import json
import os
import time
import urllib.error
import urllib.request

TESTS = [
    ("Simple question, first reply (expects Hi!; no helpdesk line before the 3rd question)", "how do i cancel a slurm job?", []),
    ("General question (expects On Ibex: / On Shaheen III:)", "where should I install miniconda?", []),
    ("Two-part question", "How do I request a GPU on Ibex, and how do I check which GPU types are free?", []),
    ("Out of scope (expects the refusal sentence, the email tips and \"Anything else you need help with?\")", "where can I buy a bike on campus?", []),
    ("Later reply in a chat (expects no Hi!)", "how do i check my storage quota on Shaheen III?",
     [{"role": "user", "content": "hello"}, {"role": "assistant", "content": "Hi! How can I help?"}]),
    ("Follow-up (expects the search question rewritten to name Shaheen III)", "and where should the environments go?",
     [{"role": "user", "content": "where do I install miniconda on Shaheen III?"},
      {"role": "assistant", "content": "Hi! On Shaheen III, install it in `$MY_SW`, the high-IOPS tier.\n\n"
                                       "Still stuck? Contact help@hpc.kaust.edu.sa"}]),
]


def call(url, path, body=None, timeout=900):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url + path, data=data, headers={"Content-Type": "application/json"},
                                 method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def stream(url, body, timeout=900):
    """POST /chat/stream; returns (final reply JSON, number of text pieces, seconds to the first piece)."""
    req = urllib.request.Request(url + "/chat/stream", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    t0, first, pieces, final, event = time.time(), None, 0, None, ""
    with urllib.request.urlopen(req, timeout=timeout) as r:
        for raw in r:
            line = raw.decode("utf-8").rstrip("\n")
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data = json.loads(line[5:].strip())
                if event == "delta":
                    pieces += 1
                    first = first if first is not None else time.time() - t0
                elif event == "done":
                    final = data
                elif event == "error":
                    raise RuntimeError(data.get("detail"))
    return final, pieces, first


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--wait", type=int, default=1800, help="seconds to wait for the models to load")
    ap.add_argument("--oos", default="", help="jsonl of out-of-scope questions ({oid, question}); each should be refused")
    args = ap.parse_args()

    t0 = time.time()
    while True:
        try:
            h = call(args.url, "/health", timeout=10)
            if h["status"] == "ok":
                print(f"Service ready after {time.time() - t0:.0f}s: {h['engine']}", flush=True)
                break
            if h.get("error"):
                raise SystemExit(f"Engine failed to load: {h['error']}")
        except (urllib.error.URLError, ConnectionError):
            pass
        if time.time() - t0 > args.wait:
            raise SystemExit("Service did not start in time; see the API log.")
        time.sleep(10)

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    lines = ["# Chatbot smoke test", "", f"Engine: {h['engine']}", ""]
    replies = {}
    for name, q, hist in TESTS:
        t = time.time()
        try:
            r = call(args.url, "/chat", {"message": q, "history": hist})
            secs = time.time() - t
            lines += [f"## {name}", "", f"**Question:** {q}", "",
                      f"searched: {r.get('question', q)}", "",
                      f"kind `{r['kind']}`, system `{r['system']}`, {len(r['sources'])} sources, {secs:.1f}s", "",
                      r["reply"], "", "---", ""]
            replies[q] = r["reply"]
            print(f"OK  {secs:5.1f}s  {r['kind']:8s} {r['system']:11s} {q}", flush=True)
        except urllib.error.HTTPError as e:
            lines += [f"## {name}", "", f"**Question:** {q}", "", f"ERROR {e.code}: {e.read().decode()}", ""]
            print(f"ERR {e.code} {q}", flush=True)
    print("\nStreaming check (/chat/stream should give the same answer as /chat, in pieces)", flush=True)
    lines += ["# Streaming check", ""]
    for q in ("how do i cancel a slurm job?", "where should I install miniconda?"):
        t = time.time()
        try:
            r, pieces, first = stream(args.url, {"message": q, "history": []})
            same = r is not None and r["reply"] == replies.get(q)
            msg = (f"{'OK ' if r and pieces > 1 else 'ERR'} first text after {first or 0:.1f}s, done {time.time() - t:.1f}s, "
                   f"{pieces} pieces, same answer as /chat: {'yes' if same else 'NO'}  {q}")
        except Exception as e:                     # noqa: BLE001 - report and continue
            msg = f"ERR {type(e).__name__}: {e}  {q}"
        print(msg, flush=True)
        lines += [f"- {msg}", ""]
    if args.oos:
        with open(args.oos, encoding="utf-8") as f:
            oos = [json.loads(line) for line in f if line.strip()]
        kinds, missed = {}, []
        print(f"\nOut-of-scope check: {len(oos)} questions, each should be refused", flush=True)
        for o in oos:
            try:
                r = call(args.url, "/chat", {"message": o["question"], "history": []})
            except urllib.error.HTTPError as e:
                r = {"kind": f"error {e.code}", "reply": e.read().decode()}
            kinds[r["kind"]] = kinds.get(r["kind"], 0) + 1
            if r["kind"] != "refusal":
                missed.append((o, r))
            print(f"  {r['kind']:8s} {o['question'][:90]}", flush=True)
        n_ref = kinds.get("refusal", 0)
        print(f"Out-of-scope: refused {n_ref}/{len(oos)}  ({kinds})", flush=True)
        lines += ["# Out-of-scope check", "", f"Refused {n_ref} of {len(oos)}. Kinds: {kinds}", "",
                  "Not refused (read each: an answer here means the bot answered something the KSL docs don't cover):", ""]
        for o, r in missed:
            lines += [f"## {o.get('oid', '')}: {o['question']}", "", f"kind `{r['kind']}`", "", r["reply"], "", "---", ""]
    with open(args.out, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"\nReplies written to {args.out}")


if __name__ == "__main__":
    main()
