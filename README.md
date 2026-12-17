# KSL Assistant

A chat assistant for the KAUST Supercomputing Lab documentation (https://docs.hpc.kaust.edu.sa). It answers
questions about Ibex and Shaheen III from the docs only, shows its sources, and points to the right helpdesk when the
docs don't cover something. It runs as a small web service with a chat widget that sits on the docs site.

The research behind every choice (retrieval study, model comparison, fine-tuning) is in the experiments repository
`ksl-rag-experiments`, which stays as the record. This repository is what runs.

| | |
|---|---|
| Search | Granite-Embedding-English-R2 + BM25, hybrid (RRF k = 2), 50 candidates, Qwen3-Reranker-4B, top 5 chunks |
| Answer model | Qwen3.8-27B, reasoning off, 8-bit on vLLM, with `src/ksl_assistant/prompts/system_prompt_scope.txt` (not fine-tuned: the untrained model answered best) |
| Database | Qdrant 1.19.1; the chatbot searches the alias `ksl_docs` |
| Docs updates | a push to the docs repo rebuilds the index, checks it and switches to it only if it is as good |
| Service | FastAPI + LangGraph; streaming answers; OWASP Top 10 for LLM Applications controls, docs scan, security report |
| Widget | plain JavaScript, KAUST colours, dark/light, BoopFace avatar, source cards, popular questions |

## Start here

| I want to… | Read |
|---|---|
| understand how it works and why it is built this way | [docs/guide.md](docs/guide.md) |
| try the chat on my laptop (no GPU) | [Try it](#try-it-on-a-laptop-no-gpu) below |
| see the real chatbot from Ibex in my browser | [docs/guide.md → Try the real chatbot on Ibex](docs/guide.md#try-the-real-chatbot-on-ibex) |
| deploy it on a server | [docs/deploy.md](docs/deploy.md) |
| set up the automatic docs update | [docs/auto_update.md](docs/auto_update.md) |
| check the security controls | [docs/security.md](docs/security.md) |
| add a new pipeline step | [docs/adding_a_step.md](docs/adding_a_step.md) |

## Try it on a laptop (no GPU)

The "fake" backend gives fixed answers without any model, so the service, the flow and the widget run anywhere
(Python 3.10 or newer):

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e ".[serve,dev]"
python -m pytest -q                                            # all tests, no GPU
KSL_BACKEND=fake KSL_FAKE_DELAY=0.1 python -m ksl_assistant.api --port 8000
# open http://localhost:8000/widget/demo.html
```

## Folder layout

```
configs/                 settings as YAML (assistant.yaml: the chatbot; update_pipeline.yaml: the docs update)
src/ksl_assistant/
  api/                   the web service (app.py), settings, security checks, email draft, popular questions
  rag/                   the answer flow (graph.py: rewrite -> search -> answer), assistant.py, postprocess.py
  llm/                   the answer model: hf (in process, 4-bit), vllm (a vLLM server) or fake
  retrieval/             hybrid search + Qwen3-Reranker-4B
  vectordb/              building a Qdrant collection
  chunking/              docs -> chunks, read with Sphinx like the docs site
  ingestion/             the automatic docs update (update.py, steps.py)
  evaluation/            retrieval check, text metrics
  insights/              monthly "Popular this month" draft
  prompts/               system_prompt.txt
  ui/widget/             the chat widget (ksl-chat.js, boopface-adapter.js, demo.html, vendor/boopface)
  data_generation/ training/ embeddings/   (training-data and fine-tuning code goes here)
docker/                  Dockerfile and docker-compose.yml (Qdrant + chatbot + indexer [+ vLLM])
deploy/docs_repo/        the GitHub workflow that goes into the docs repository
scripts/                 update_index.sh, smoke_test.py, docker/, slurm/ (Ibex jobs)
pipelines/               Kubeflow components (same code, different wrapper)
data/check/              the retrieval check and out-of-scope questions (committed)
tests/                   pytest, no GPU needed
data/ models/ logs/      local only, never committed (except data/check)
```

## Workflow

Edit on the Mac → `git push origin test` → `git pull origin test` on Ibex → `sbatch`. Never edit on Ibex.
Every new step follows the same pattern: module in `src/` + config in `configs/` + sbatch in `scripts/slurm/` +
component in `pipelines/components/` + test in `tests/`.
