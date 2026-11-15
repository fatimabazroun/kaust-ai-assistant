# KSL Documentation AI Assistant

Answers questions about KAUST Supercomputing Lab documentation using retrieval (RAG) and
**Qwen3.8-27B (reasoning off)** served by **vLLM**. Model choice and retrieval setup come from the
experiments repo, which stays as the research record.

## Folder layout

```
configs/            every setting (models, paths, thresholds) as YAML — no settings in code
src/ksl_assistant/
  ingestion/        load and clean the documentation
  chunking/         split documents into chunks
  embeddings/       embedding model (base + fine-tuned)
  vectordb/         Qdrant indexing
  retrieval/        hybrid search + re-ranking
  prompts/          versioned prompts
  llm/              vLLM client through LangChain (base model or LoRA adapter)
  rag/              the answer chain (+ conversation memory)
  data_generation/  synthetic training questions + automatic filters
  training/         LoRA fine-tuning (Qwen) and embedding fine-tuning
  evaluation/       BLEU/ROUGE/accuracy, judge metrics, retrieval metrics
  api/  ui/         service and chat interface
  utils/            config, logging, seeds
pipelines/          Kubeflow components (same code, different wrapper)
scripts/slurm/      sbatch files for Ibex
docker/             container image for Kubeflow / deployment
tests/              pytest checks
docs/               design notes
data/ models/ logs/ local only, never committed
```

## Setup (Ibex)

```bash
python -m venv /ibex/user/$USER/venvs/ksl-assistant
source /ibex/user/$USER/venvs/ksl-assistant/bin/activate
pip install -e ".[dev,tracking]"
```

## Working example: text metrics

```bash
# locally (uses the small sample in tests/fixtures)
python -m ksl_assistant.evaluation.text_metrics --config configs/eval_text_metrics.yaml

# on Ibex
sbatch scripts/slurm/eval_text_metrics.sbatch
```

Outputs `per_question.csv` and `summary.json` in the `output_dir` from the config.
Every new step follows the same pattern: **module in `src/` + config in `configs/` + sbatch in
`scripts/slurm/` + component in `pipelines/components/` + test in `tests/`.**

## Workflow

Edit on Mac → push to `test` → `git pull` on Ibex → `sbatch`. Never edit on Ibex.
