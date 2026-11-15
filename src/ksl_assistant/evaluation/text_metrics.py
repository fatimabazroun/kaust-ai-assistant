"""Text-overlap metrics: BLEU, ROUGE, exact match and token F1.

Compares each model answer with its reference answer. These metrics are cheap
(no judge, no GPU) and are reported next to the judge metrics (correctness,
faithfulness) so fine-tuned and base models can be compared the same way.

Input : a JSONL file, one answer per line (field names set in the config).
Output: per_question.csv  - one row per question
        summary.json      - averages, overall and per persona

Run:
    python -m ksl_assistant.evaluation.text_metrics --config configs/eval_text_metrics.yaml
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import string
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean

import sacrebleu
from rouge_score import rouge_scorer

from ksl_assistant.utils.config import load_config
from ksl_assistant.utils.logging import get_logger

log = get_logger(__name__)

METRICS = ["bleu", "rouge1", "rouge2", "rougeL", "exact_match", "token_f1"]


# ---------- helpers ----------
def normalise(text: str) -> str:
    """Lower-case, remove punctuation and extra spaces (standard QA normalisation)."""
    text = text.lower()
    text = "".join(ch for ch in text if ch not in set(string.punctuation))
    text = re.sub(r"\b(a|an|the)\b", " ", text)
    return " ".join(text.split())


def token_f1(prediction: str, reference: str) -> float:
    pred, ref = normalise(prediction).split(), normalise(reference).split()
    if not pred or not ref:
        return float(pred == ref)
    common = Counter(pred) & Counter(ref)
    overlap = sum(common.values())
    if overlap == 0:
        return 0.0
    precision, recall = overlap / len(pred), overlap / len(ref)
    return 2 * precision * recall / (precision + recall)


def read_jsonl(path: Path) -> list[dict]:
    with path.open() as f:
        return [json.loads(line) for line in f if line.strip()]


# ---------- main logic ----------
def score_rows(rows: list[dict], fields: dict) -> list[dict]:
    """Score every answer against its reference. Skips rows without a reference."""
    scorer = rouge_scorer.RougeScorer(["rouge1", "rouge2", "rougeL"], use_stemmer=True)
    results = []
    for row in rows:
        answer = (row.get(fields["answer"]) or "").strip()
        reference = (row.get(fields["reference"]) or "").strip()
        if not reference:
            continue  # out-of-scope questions have no reference text to compare with
        rouge = scorer.score(reference, answer)
        results.append({
            "id": row.get(fields["id"], ""),
            "group": row.get(fields["group"], "all") if fields.get("group") else "all",
            "bleu": sacrebleu.sentence_bleu(answer, [reference]).score / 100,
            "rouge1": rouge["rouge1"].fmeasure,
            "rouge2": rouge["rouge2"].fmeasure,
            "rougeL": rouge["rougeL"].fmeasure,
            "exact_match": float(normalise(answer) == normalise(reference)),
            "token_f1": token_f1(answer, reference),
        })
    return results


def summarise(results: list[dict], rows: list[dict], fields: dict) -> dict:
    answers = [(r.get(fields["answer"]) or "") for r in rows if (r.get(fields["reference"]) or "").strip()]
    references = [(r.get(fields["reference"]) or "") for r in rows if (r.get(fields["reference"]) or "").strip()]
    summary = {
        "n_scored": len(results),
        "n_skipped_no_reference": len(rows) - len(results),
        "corpus_bleu": sacrebleu.corpus_bleu(answers, [references]).score / 100 if results else 0.0,
        "mean": {m: round(mean(r[m] for r in results), 4) for m in METRICS} if results else {},
    }
    groups = defaultdict(list)
    for r in results:
        groups[r["group"]].append(r)
    if len(groups) > 1:
        summary["by_group"] = {
            g: {"n": len(rs), **{m: round(mean(r[m] for r in rs), 4) for m in METRICS}}
            for g, rs in sorted(groups.items())
        }
    return summary


def log_to_mlflow(cfg: dict, summary: dict, out_dir: Path) -> None:
    mcfg = cfg.get("mlflow", {})
    if not mcfg.get("enabled"):
        return
    import mlflow  # imported only when used

    mlflow.set_tracking_uri(mcfg["tracking_uri"])
    mlflow.set_experiment(mcfg["experiment"])
    with mlflow.start_run(run_name=cfg.get("run_name")):
        mlflow.log_params({"input": cfg["input"], **cfg.get("tags", {})})
        mlflow.log_metric("corpus_bleu", summary["corpus_bleu"])
        for m, v in summary["mean"].items():
            mlflow.log_metric(m, v)
        mlflow.log_artifacts(str(out_dir))
    log.info("Logged to MLflow experiment '%s'", mcfg["experiment"])


def run(cfg: dict) -> dict:
    fields = cfg["fields"]
    rows = read_jsonl(Path(cfg["input"]))
    log.info("Read %d answers from %s", len(rows), cfg["input"])

    results = score_rows(rows, fields)
    summary = summarise(results, rows, fields)

    out_dir = Path(cfg["output_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)
    with (out_dir / "per_question.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["id", "group", *METRICS])
        writer.writeheader()
        writer.writerows(results)
    (out_dir / "summary.json").write_text(json.dumps(summary, indent=2))
    log.info("Scored %d answers -> %s", summary["n_scored"], out_dir)
    log.info("Means: %s", summary["mean"])

    log_to_mlflow(cfg, summary, out_dir)
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--config", required=True, help="YAML config file")
    parser.add_argument("--input", help="override the input file in the config")
    parser.add_argument("--output-dir", help="override the output folder in the config")
    args = parser.parse_args()

    cfg = load_config(args.config)
    if args.input:
        cfg["input"] = args.input
    if args.output_dir:
        cfg["output_dir"] = args.output_dir
    run(cfg)


if __name__ == "__main__":
    main()
