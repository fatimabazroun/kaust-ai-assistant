# Pipelines (Kubeflow)

Each step of the project is a Python module in `src/ksl_assistant/`. The same module runs in two places:

| Where | Who runs the step | Wrapper |
|---|---|---|
| Ibex (now) | Slurm | `infrastructure/slurm/*.sbatch` |
| Kubernetes cluster (later) | Kubeflow Pipelines | `infrastructure/kubeflow/components/*.py` |

So moving to Kubeflow means writing a thin component per step and a `pipeline.py` that chains them;
the step code itself does not change.

Planned pipeline (one component per step):

`ingest → chunk → index → generate_data → train_lora / train_embeddings → evaluate (text_metrics + judge) → register (MLflow)`

Kubeflow needs a Kubernetes cluster (kind/minikube on a workstation, or a cloud cluster); it cannot run on Ibex (Slurm).
MLflow is used in both places to record parameters, metrics and models.
