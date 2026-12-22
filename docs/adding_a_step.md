# Adding a new step

Copy the text-metrics example:

1. Code: `src/ksl_assistant/<area>/<step>.py` with a `run(cfg)` function and a `main()` that reads `--config`.
2. Config: `configs/<step>.yaml` — paths, model names, hyper-parameters.
3. Slurm: `infrastructure/slurm/<step>.sbatch` — calls `python -m ksl_assistant.<area>.<step> --config ...`.
4. Kubeflow: `infrastructure/kubeflow/components/<step>.py` — imports and calls the same `run(cfg)`.
5. Test: `tests/test_<step>.py` with a tiny fixture so it runs in seconds.
6. Tracking: log parameters, metrics and outputs to MLflow inside `run(cfg)`.
