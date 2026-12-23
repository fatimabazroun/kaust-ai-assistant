# KSL Assistant (Exa)

Exa is a chat assistant for the KAUST Supercomputing Lab documentation (https://docs.hpc.kaust.edu.sa). It answers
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
src/ksl_assistant/        the assistant itself (what the Docker image contains)
  api/                   the web service (app.py): endpoints, settings, ready answers, answer cache, MCP server,
                         email draft
  guardrails/            safety checks on input and output (OWASP LLM Top 10)
  observability/         the daily security and usage report (tokens, refusals, thumbs)
  rag/                   the answer flow (graph.py: understand -> search -> answer), assistant.py, postprocess.py
  llm/                   the answer model: vllm (a vLLM server), hf (in process, 4-bit) or fake
  retrieval/             hybrid search + Qwen3-Reranker-4B
  vectordb/              building a Qdrant collection
  chunking/              docs -> chunks, read with Sphinx like the docs site
  ingestion/             the automatic docs update (update.py, steps.py, retrieval_check.py)
  insights/              popular questions and the monthly ready-answer draft
  prompts/               the model's instructions
  ui/                    the chat widget (widget/) and the review page (admin/)
  data_generation/ training/ embeddings/   (training-data and fine-tuning code goes here)
evaluation/              tests of the running chatbot (checks.py, load_test.py), the benchmark and its judges,
                         MLflow logging: used by KSL and the report, not part of the service
infrastructure/
  docker/                Dockerfile, docker-compose.yml (Qdrant + chatbot + indexer [+ vLLM]), update scripts
  kubernetes/            placeholders for a Kubernetes / KServe deployment (not tested yet)
  kubeflow/              Kubeflow components (same code, different wrapper)
  slurm/                 the Ibex jobs (chatbot, tests, benchmark, index update)
  github/                the workflow that goes into the docs repository
data/check/              test questions, test chats, attacks (committed)
data/faq/faq.json        the approved ready answers (committed)
docs/                    guide, architecture, security, deployment
tests/                   pytest, no GPU needed
data/ models/ logs/      local only, never committed (except data/check and data/faq/faq.json)
```

## Workflow

Edit on the Mac → `git push origin main` → `git pull` on Ibex → `sbatch`. Never edit on Ibex.
Every new step follows the same pattern: module in `src/` + config in `configs/` + sbatch in `infrastructure/slurm/` +
component in `infrastructure/kubeflow/components/` + test in `tests/`.
