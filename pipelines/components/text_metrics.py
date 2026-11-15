"""Kubeflow Pipelines (KFP v2) component for the text-metrics step.

It runs the SAME code as the Slurm job (ksl_assistant.evaluation.text_metrics);
only the wrapper changes. On Ibex, Slurm runs the step; on a Kubernetes cluster,
Kubeflow runs it inside the container image built from docker/Dockerfile.

Compile:  python pipelines/components/text_metrics.py   -> text_metrics_component.yaml
"""
from kfp import dsl

IMAGE = "ksl-assistant:0.1.0"   # built from docker/Dockerfile


@dsl.component(base_image=IMAGE)
def text_metrics(
    answers: dsl.Input[dsl.Dataset],
    results: dsl.Output[dsl.Artifact],
    metrics: dsl.Output[dsl.Metrics],
    group_field: str = "persona",
):
    import json
    from pathlib import Path

    from ksl_assistant.evaluation.text_metrics import run

    cfg = {
        "input": answers.path,
        "output_dir": results.path,
        "fields": {"id": "question_id", "answer": "answer",
                   "reference": "reference_answer", "group": group_field},
    }
    summary = run(cfg)
    metrics.log_metric("corpus_bleu", summary["corpus_bleu"])
    for name, value in summary["mean"].items():
        metrics.log_metric(name, value)
    Path(results.path, "summary.json").write_text(json.dumps(summary, indent=2))


if __name__ == "__main__":
    from kfp import compiler
    compiler.Compiler().compile(text_metrics, "pipelines/components/text_metrics_component.yaml")
