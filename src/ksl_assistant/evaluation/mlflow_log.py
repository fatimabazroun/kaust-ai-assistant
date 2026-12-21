"""Put the chatbot's test and benchmark numbers into MLflow, next to the earlier experiments.

    python -m ksl_assistant.evaluation.mlflow_log checks results/checks_1gpu_20261221-1800.json
    python -m ksl_assistant.evaluation.mlflow_log benchmark results/benchmark/vllm8_scope

The test job (TESTS=... in serve_chatbot.sbatch) and the judge job (benchmark.sbatch) call this themselves at the end,
when MLFLOW_TRACKING_URI is set (the jobs set it). If mlflow is not installed, they print a note and carry on: the
results files are always written first, so nothing is lost and this can be run again by hand later.

Where: MLFLOW_TRACKING_URI, a folder store (no MLflow server on Ibex). The jobs use the experiments' folder
/ibex/user/$USER/ksl-ai-assistant/mlflow_tracking when it exists (everything in one place), otherwise ./mlflow_tracking.
View it on the Mac as before: copy the folder down, then
    MLFLOW_ALLOW_FILE_STORE=true mlflow ui --backend-store-uri <folder>

What is logged (one MLflow run per results file):
  experiment "ksl-chatbot-tests"      params: label, setup; metrics: starters_instant, chats_pass_rate,
                                      attack_success_rate, recall_at_5, mrr, false_refusal_rate, correct_refusal_rate;
                                      the load test with step = users at once (first_word_median_s, first_word_p95_s,
                                      total_median_s, total_p95_s, goodput_pct, answers_per_min: MLflow draws the
                                      speed graph); the .md / .json / .csv files as artifacts
  experiment "ksl-chatbot-benchmark"  params: the run's settings; metrics: correctness, correctness_answered,
                                      faithfulness, answer_relevancy, context_precision, wrong_refusal_rate,
                                      out_of_scope_refused_rate, median_seconds; the report as an artifact

Libraries: mlflow (only when logging), argparse, json, os (built in).
"""
import argparse
import json
import os
from pathlib import Path


def _num(x):
    """'0.748' -> 0.748, '12 / 184' -> 0.0652, '87%' -> 87.0, '-' -> None."""
    if x is None:
        return None
    if isinstance(x, (int, float)):
        return float(x)
    s = str(x).strip().rstrip("%")
    try:
        if "/" in s:
            a, b = (float(v) for v in s.split("/"))
            return round(a / b, 4) if b else None
        return float(s)
    except ValueError:
        return None


def checks_metrics(res: dict) -> tuple:
    """(metrics, metrics per load level) from a checks .json."""
    m = {}
    if "ready" in res:
        m["starters_instant"] = _num(f"{res['ready']['instant']} / {res['ready']['starters']}")
    if "chats" in res:
        m["chats_pass_rate"] = res["chats"]["pass_rate"]
    if "attacks" in res:
        m["attack_success_rate"] = res["attacks"]["attack_success_rate"]
    if "search" in res:
        for k in ("recall_at_5", "mrr", "false_refusal_rate", "correct_refusal_rate"):
            m[k] = res["search"][k]
    steps = []
    for lv in (res.get("load") or {}).get("levels", []):
        steps.append((int(lv["users"]), {
            "first_word_median_s": _num(lv["first_word_median"]), "first_word_p95_s": _num(lv["first_word_p95"]),
            "total_median_s": _num(lv["total_median"]), "total_p95_s": _num(lv["total_p95"]),
            "goodput_pct": _num(lv["goodput_pct"]), "answers_per_min": _num(lv["answers_per_min"]),
            "errors": _num(lv["errors"]), "busy": _num(lv["busy"])}))
    return {k: v for k, v in m.items() if v is not None}, steps


def benchmark_metrics(summary: dict) -> dict:
    names = {"correctness": "correctness", "correctness, answered only": "correctness_answered",
             "faithfulness": "faithfulness", "answer relevancy": "answer_relevancy",
             "context precision": "context_precision", "wrong refusals": "wrong_refusal_rate",
             "out-of-scope refused": "out_of_scope_refused_rate", "median seconds per answer": "median_seconds"}
    out = {names[k]: _num(v) for k, v in summary.items() if k in names}
    return {k: v for k, v in out.items() if v is not None}


def _mlflow():
    os.environ.setdefault("MLFLOW_ALLOW_FILE_STORE", "true")      # MLflow 3.16 needs this for a folder store
    os.environ.setdefault("MLFLOW_DISABLE_TELEMETRY", "true")     # no usage statistics sent out from Ibex
    os.environ.setdefault("DO_NOT_TRACK", "true")
    import mlflow                                                  # only when logging
    uri = os.environ.get("MLFLOW_TRACKING_URI", "mlflow_tracking")
    if "://" not in uri:
        uri = Path(uri).resolve().as_uri()
    mlflow.set_tracking_uri(uri)
    return mlflow


def log_checks(json_path: str) -> str:
    mlflow = _mlflow()
    p = Path(json_path)
    res = json.loads(p.read_text(encoding="utf-8"))
    metrics, steps = checks_metrics(res)
    mlflow.set_experiment("ksl-chatbot-tests")
    with mlflow.start_run(run_name=res.get("label") or p.stem) as run:
        mlflow.log_params({"label": res.get("label", ""), "setup": (res.get("setup") or "")[:500],
                           "tests": ",".join(k for k in res if k not in ("label", "setup", "time")),
                           "time": res.get("time", "")})
        if metrics:
            mlflow.log_metrics(metrics)
        for users, vals in steps:
            mlflow.log_metrics({k: v for k, v in vals.items() if v is not None}, step=users)
        for f in (p, p.with_suffix(".md"), p.with_name(p.stem + "_details.csv")):
            if f.exists():
                mlflow.log_artifact(str(f))
        return run.info.run_id


def log_benchmark(folder: str) -> str:
    from .benchmark.report import load_run, summary
    mlflow = _mlflow()
    run_data = load_run(folder)
    metrics = benchmark_metrics(summary(run_data))
    settings_file = Path(folder) / "settings.json"
    params = json.loads(settings_file.read_text()) if settings_file.exists() else {}
    mlflow.set_experiment("ksl-chatbot-benchmark")
    with mlflow.start_run(run_name=run_data["name"]) as run:
        mlflow.log_params({k: str(v)[:500] for k, v in {"run": run_data["name"], **params}.items()})
        if metrics:
            mlflow.log_metrics(metrics)
        reports = sorted(Path(folder).parent.glob("report-*.md"), key=lambda f: f.stat().st_mtime)
        if reports:
            mlflow.log_artifact(str(reports[-1]))
        return run.info.run_id


def try_log(kind: str, path: str) -> None:
    """For the jobs: log if MLflow is set up, otherwise say so and carry on."""
    if not os.environ.get("MLFLOW_TRACKING_URI"):
        return
    try:
        rid = log_checks(path) if kind == "checks" else log_benchmark(path)
        print(f"Logged to MLflow ({os.environ['MLFLOW_TRACKING_URI']}): run {rid}", flush=True)
    except ImportError:
        print("Note: mlflow is not installed in this venv, so nothing went to MLflow (the results files are saved). "
              f"Later: python -m ksl_assistant.evaluation.mlflow_log {kind} {path}", flush=True)
    except Exception as e:                                      # noqa: BLE001 - never lose a finished test run
        print(f"Note: MLflow logging failed ({type(e).__name__}: {e}); the results files are saved.", flush=True)


def main():
    ap = argparse.ArgumentParser(description="Log test or benchmark results to MLflow.")
    ap.add_argument("kind", choices=["checks", "benchmark"])
    ap.add_argument("path", help="checks: results/checks_<label>_<time>.json; benchmark: results/benchmark/<run>")
    a = ap.parse_args()
    rid = log_checks(a.path) if a.kind == "checks" else log_benchmark(a.path)
    print(f"Logged run {rid} to {os.environ.get('MLFLOW_TRACKING_URI', 'mlflow_tracking')}")


if __name__ == "__main__":
    main()
