"""Step 5 of the benchmark: one table for one or more runs, and which questions got better or worse.

    python -m evaluation.benchmark.report results/benchmark/hf_current results/benchmark/vllm_current \
        results/benchmark/vllm_scope [--out results/benchmark/report.md]

A run is a folder with <name>.jsonl (answers), .scores.jsonl (refusals), .faithfulness_v2.jsonl,
.correctness_v2.jsonl and .quality.jsonl (answer relevancy, context precision; optional). The first run is the reference for the better/worse lists. An older run from the experiments
repository can be compared too: give its folder and --model-file names with --name folder=file.

Numbers (computed the same way for every run given, so add the earlier baseline run to compare like with like):
  wrong refusals   answerable questions that were refused / answerable questions checked
  correctness      mean fact-based correctness over the answerable questions, refusals counted as 0
  answered only    the same mean over the answered (not refused) questions
  faithfulness     mean claim-based faithfulness over the answered questions
  answer relevancy mean over the answered questions: does it address what was asked (1 / 0.5 / 0; quality.py)
  context precision mean over the answered questions: useful chunks ranked first (RAGAS; quality.py)
  out-of-scope     out-of-scope questions refused / out-of-scope questions
  time             median seconds per answer (search + answer), and how many were quick-refused

Libraries: argparse, json, statistics (built in).
"""
import argparse
import json
import statistics
from pathlib import Path


def jl(path: Path) -> dict:
    if not path.exists():
        return {}
    return {r["question_id"]: r for r in map(json.loads, filter(str.strip, path.read_text().splitlines()))}


def load_run(folder: str, name: str = "") -> dict:
    folder = Path(folder)
    name = name or folder.name
    base = folder / name
    return {"name": name, "answers": jl(Path(str(base) + ".jsonl")), "scores": jl(Path(str(base) + ".scores.jsonl")),
            "faith": jl(Path(str(base) + ".faithfulness_v2.jsonl")),
            "corr": jl(Path(str(base) + ".correctness_v2.jsonl")),
            "quality": jl(Path(str(base) + ".quality.jsonl"))}


def per_question(run: dict) -> dict:
    """question_id -> correctness with refusals as 0 (answerable questions only)."""
    out = {}
    for qid, s in run["scores"].items():
        if not s.get("answerable") or s.get("refused") is None:
            continue
        out[qid] = 0.0 if s["refused"] else run["corr"].get(qid, {}).get("correctness_v2")
    return out


def summary(run: dict) -> dict:
    sc = run["scores"].values()
    ans = [s for s in sc if s.get("answerable") and s.get("refused") is not None]
    oos = [s for s in sc if not s.get("answerable") and s.get("refused") is not None]
    refused = [s for s in ans if s["refused"]]
    pq = per_question(run)
    answered_ids = [s["question_id"] for s in ans if not s["refused"]]
    corr_all = [v for v in pq.values() if v is not None]
    corr_answered = [run["corr"][q]["correctness_v2"] for q in answered_ids if q in run["corr"]]
    faith = [run["faith"][q]["faithfulness_v2"] for q in answered_ids if q in run["faith"]]
    rel = [run["quality"][q]["answer_relevancy"] for q in answered_ids
           if run["quality"].get(q, {}).get("answer_relevancy") is not None]
    ctx = [run["quality"][q]["context_precision"] for q in answered_ids
           if run["quality"].get(q, {}).get("context_precision") is not None]
    secs = [a["end_to_end_ms"] / 1000 for a in run["answers"].values() if a.get("end_to_end_ms") is not None]
    return {
        "wrong refusals": f"{len(refused)} / {len(ans)}",
        "correctness": f"{statistics.mean(corr_all):.3f}" if corr_all else "-",
        "correctness, answered only": f"{statistics.mean(corr_answered):.3f}" if corr_answered else "-",
        "faithfulness": f"{statistics.mean(faith):.3f}" if faith else "-",
        "answer relevancy": f"{statistics.mean(rel):.3f}" if rel else "-",
        "context precision": f"{statistics.mean(ctx):.3f}" if ctx else "-",
        "out-of-scope refused": f"{sum(s['refused'] for s in oos)} / {len(oos)}",
        "correct enough (all essential facts)": str(sum(1 for q in answered_ids if run["corr"].get(q, {}).get("correct_enough"))),
        "median seconds per answer": f"{statistics.median(secs):.1f}" if secs else "-",
        "quick refusals": str(sum(1 for a in run["answers"].values() if a.get("quick_refusal"))),
        "not scored yet": str(sum(1 for q in answered_ids if q not in run["corr"])),
    }


def compare(ref: dict, other: dict, margin: float = 0.2) -> tuple:
    a, b = per_question(ref), per_question(other)
    both = [q for q in a if q in b and a[q] is not None and b[q] is not None]
    better = sorted((q for q in both if b[q] - a[q] >= margin), key=lambda q: a[q] - b[q])
    worse = sorted((q for q in both if a[q] - b[q] >= margin), key=lambda q: b[q] - a[q])
    return better, worse, a, b


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("runs", nargs="+", help="run folders; folder=file to name the files inside")
    ap.add_argument("--out", default="")
    a = ap.parse_args()
    runs = [load_run(*r.split("=", 1)) if "=" in r else load_run(r) for r in a.runs]
    sums = [summary(r) for r in runs]
    lines = [f"# Benchmark ({max(len(r['answers']) for r in runs)} questions)", "", "| | " + " | ".join(r["name"] for r in runs) + " |",
             "|---|" + "---|" * len(runs)]
    for key in sums[0]:
        lines.append(f"| {key} | " + " | ".join(s[key] for s in sums) + " |")
    ref = runs[0]
    for other in runs[1:]:
        better, worse, x, y = compare(ref, other)
        lines += ["", f"## {other['name']} vs {ref['name']} (correctness change of 0.2 or more)", "",
                  f"Better on {len(better)}, worse on {len(worse)} questions.", ""]
        for title, ids in (("Worse", worse), ("Better", better)):
            if ids:
                lines.append(f"**{title}:**")
                for q in ids[:25]:
                    question = (other["answers"].get(q) or ref["answers"].get(q) or {}).get("question", "")
                    lines.append(f"- {q} {x[q]:.2f} -> {y[q]:.2f}  {question[:100]}")
                lines.append("")
    text = "\n".join(lines) + "\n"
    print(text)
    if a.out:
        Path(a.out).write_text(text, encoding="utf-8")
        print(f"Wrote {a.out}")


if __name__ == "__main__":
    main()
