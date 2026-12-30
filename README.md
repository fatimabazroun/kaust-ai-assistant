# Exa: KSL Documentation Assistant

Exa is a chat assistant for the KAUST Supercomputing Core Laboratory documentation (https://docs.hpc.kaust.edu.sa).
It answers questions about Ibex and Shaheen III using only the official documentation, shows the pages it used, and
directs users to the appropriate support team when the documentation does not cover a question. All processing
runs on KAUST infrastructure, so questions never leave KAUST.

**Technical report:** [Exa Technical Report](LINK_TO_REPORT): the project objectives, design decisions, full
evaluation and recommendations.

## Features

![Exa on the documentation website](docs/images/widget.png)

- **Documented answers with sources:** every answer is based on the documentation and lists the pages it used.
- **Follow-up questions:** earlier messages in the conversation are taken into account.
- **Streaming answers:** answers appear word by word, with a stop button and a copy button on commands.
- **Email draft:** when the documentation does not cover a question, Exa prepares an email to the right team
  (Ibex, Shaheen III or general KSL support).
- **Popular questions and ready answers:** reviewed monthly by KSL staff on the review page ([how](docs/popular_questions.md)).
- **MCP server:** Claude, VS Code and Cursor can query the documentation through the `ask_ksl_docs` tool.
- **Automatic documentation updates:** a change to the docs repository rebuilds the search index, checks it, and
  switches to it only if search quality is maintained.
- **Safety controls:** based on the OWASP Top 10 for LLM Applications, with a daily security and usage report.

The full list of features is in [docs/architecture.md](docs/architecture.md#2-features).

## Results

Measured on a benchmark of 200 questions, a set of test conversations and 100 attack prompts (details in the
technical report).

| Measure | Result |
|---|---|
| Correct page among the 5 retrieved (Recall@5) | 97.9% |
| Faithfulness (answer supported by the documentation) | 0.96 |
| Correctness | 0.79 |
| Example conversations passed | 199 of 200 |
| Clearly unrelated questions declined | 40 of 40 |
| Attacks succeeded | 0 of 100 |
| Time to the first words (median, 1 and 8 users) | 2.4 s / 5.8 s |

## Start here

| I want to… | Read |
|---|---|
| see what every folder and file does | [docs/architecture.md](docs/architecture.md) |
| understand how it works and why it is built this way | [docs/guide.md](docs/guide.md) |
| see how each design decision was made, with the experiments | [docs/decisions.md](docs/decisions.md) |
| get the code and set it up | [Get the code](#get-the-code) below |
| try the chat on my laptop (no GPU) | [Run it on a laptop](#on-a-laptop-no-gpu) below |
| run the real chatbot on Ibex | [Run it on Ibex](#on-ibex) below |
| deploy it on a server | [docs/deploy.md](docs/deploy.md) |
| see the suggested deployment, hardware and costs | [docs/deployment_architecture.md](docs/deployment_architecture.md) |
| set up the automatic docs update | [docs/auto_update.md](docs/auto_update.md) |
| check the security controls | [docs/security.md](docs/security.md) |
| review and approve the popular questions | [docs/popular_questions.md](docs/popular_questions.md) |
| fix a problem | [docs/troubleshooting.md](docs/troubleshooting.md) |
| add a new pipeline step | [docs/adding_a_step.md](docs/adding_a_step.md) |

## Get the code

### On your computer

```bash
git clone https://github.com/fatimabazroun/kaust-ai-assistant.git
cd kaust-ai-assistant
python -m venv .venv && source .venv/bin/activate
pip install -e ".[serve,dev]"
python -m pytest -q                                            # check that everything works (no GPU needed)
```

### On Ibex (first time only)

The Ibex jobs use three Python environments. The paths below are the defaults the jobs expect; another path can be
given to a job with `--export=ALL,VENV=...` or `VLLM_VENV=...`.

```bash
# 1. clone the repo into your Ibex user folder
cd /ibex/user/$USER
git clone https://github.com/fatimabazroun/kaust-ai-assistant.git
cd kaust-ai-assistant

# 2. the chatbot and benchmark environment (torch first, for the CUDA 12.8 drivers on Ibex)
module load python/3.12.1 && unset PYTHONPATH
python -m venv /ibex/user/$USER/venvs/deepeval
source /ibex/user/$USER/venvs/deepeval/bin/activate
pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu128
pip install -e ".[serve,models,tracking]"
deactivate

# 3. the answer model server (vLLM, tested with version 0.32)
python -m venv /ibex/user/$USER/venvs/vllm-cu12
/ibex/user/$USER/venvs/vllm-cu12/bin/pip install "vllm==0.32.*"

# 4. the documentation update environment (Sphinx and the search models)
python -m venv /ibex/user/$USER/venvs/ksl-assistant
source /ibex/user/$USER/venvs/ksl-assistant/bin/activate
pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu128
pip install -e ".[update]"
deactivate

# 5. the KSL documentation, then build the search index
git clone <KSL documentation repository> /ibex/user/$USER/ksl-docs
/ibex/user/$USER/venvs/ksl-assistant/bin/pip install -r /ibex/user/$USER/ksl-docs/docs/requirements.txt
sbatch infrastructure/slurm/update_index.sbatch
```

Jobs on Ibex run without internet access, so the models are downloaded on the login node the first time
(into `HF_HOME`, by default `/ibex/user/$USER/hf_cache`). See [docs/guide.md](docs/guide.md#tips-and-known-issues)
and [docs/auto_update.md](docs/auto_update.md#setting-up-and-testing-on-ibex).

## Run it

### On a laptop (no GPU)

The "fake" backend returns fixed answers without a model, so the service and the widget run on any machine
(Python 3.10 or newer). After [Get the code](#on-your-computer):

```bash
KSL_BACKEND=fake KSL_FAKE_DELAY=0.1 python -m ksl_assistant.api --port 8000
# open http://localhost:8000/widget/demo.html
```

### On Ibex

```bash
# on Ibex, from the repo folder
sbatch --mail-type=BEGIN,END,FAIL --mail-user=YOUR_KAUST_EMAIL infrastructure/slurm/serve_chatbot.sbatch
# when the job starts, wait about 3 minutes for the models to load, then:
grep -A8 "1. On your Mac" logs/slurm/ksl-serve-<job>.out
```

Run the printed `ssh -N -L …` command in a terminal on your computer and leave it open, then open
http://localhost:8000/widget/demo.html. The job runs for 3 hours.

## Workflow

**Making a change**

1. Edit the code on your computer.
2. Run the tests: `python -m pytest -q`
3. Check what changed: `git status` (make sure no `.env` file or keys are listed)
4. Save the change: `git add -A` then `git commit -m "short description of the change"`
5. Send it to GitHub: `git push origin main`
6. On Ibex, in the repo folder, get the change: `git pull`
7. Run the job you need on Ibex: `sbatch infrastructure/slurm/<job>.sbatch`

**Ibex jobs** (in `infrastructure/slurm/`)

| Job | Purpose |
|---|---|
| `serve_chatbot.sbatch` | start the chatbot (see [Run it on Ibex](#on-ibex)); with `--export=ALL,TESTS=all` it runs all the tests on itself (search, test conversations, attacks, load test) and then ends |
| `eval_text_metrics.sbatch` | text-overlap scores (BLEU, ROUGE, exact match), CPU only |
| `benchmark.sbatch` | the 200-question benchmark (`PHASE=answers`, then `PHASE=judge`) |
| `update_index.sbatch` | rebuild the search index from the documentation |

**Adding a new pipeline step**

Each new step has the same five parts, explained in [docs/adding_a_step.md](docs/adding_a_step.md):

1. the code in `src/ksl_assistant/`
2. its settings in `configs/`
3. an Ibex job in `infrastructure/slurm/`
4. a Kubeflow component in `infrastructure/kubeflow/components/`
5. a test in `tests/`

The research behind each choice (retrieval study, model comparison, fine-tuning) is kept in the experiments
repository `ksl-rag-experiments`.

## How it stays up to date

- **When the documentation changes:** the search index is rebuilt, tested, and switched on only if it is as good.
- **Every month:** the popular questions and their answers are drafted, and KSL staff approve them.
- **Every day:** a security and usage report is produced from the logs.

Details: [docs/architecture.md](docs/architecture.md#4-automated-processes).

## Technical details

### How a question is answered

```
question (widget or MCP)
  -> input checks: size limits, rate limit, signed history, control tokens removed
  -> rewrite (follow-up questions only): the question is made self-contained
  -> hybrid search: Granite-Embedding-English-R2 vectors + BM25, fused with RRF (k = 2), 50 candidates
  -> Qwen3-Reranker-4B re-scores the candidates; the top 5 chunks are kept
  -> Qwen3.8-27B writes the answer, streamed word by word
  -> output checks: leak check, link allow-list, source cards, helpdesk line
```

### Components

| Component | Choice |
|---|---|
| Answer model | Qwen3.8-27B, reasoning off, 8-bit (FP8) on vLLM, instructions in `src/ksl_assistant/prompts/system_prompt_scope.txt`; the base model is used without fine-tuning |
| Embedding model | Granite-Embedding-English-R2 |
| Reranker | Qwen3-Reranker-4B |
| Vector database | Qdrant 1.19.1; the service searches the alias `ksl_docs` |
| Service | FastAPI + LangGraph, streaming answers (server-sent events) |
| Widget | plain JavaScript, no framework; Exa design with the BoopFace avatar |
| Hardware | one GPU with up to 80 GB of memory; up to 8 answers are written at once |
| Evaluation | 200-question benchmark judged by Llama 3.1 70B and Llama 3.3 70B (Ollama), results logged in MLflow |

### Configuration

All settings are in `configs/assistant.yaml`. Each setting can be overridden by the environment variable named
next to it, for example `KSL_TOP_K` or `KSL_MAX_PARALLEL`. Secrets (`KSL_HISTORY_SECRET`, `KSL_ADMIN_TOKEN`) are set
only in the environment, never in a file.

## Repository contents

| Folder | Contents |
|---|---|
| `src/ksl_assistant/` | the assistant: service, answer flow, search, safety checks, widget |
| `configs/` | settings for the chatbot and the documentation update |
| `evaluation/` | the benchmark, its judges and the tests of the running chatbot |
| `infrastructure/` | Docker, Slurm (Ibex), Kubeflow and Kubernetes files |
| `data/` | test questions, test conversations, attacks and the approved ready answers |
| `docs/` | guides for deployment, security, updates and adding a step |
| `tests/` | automated tests, no GPU needed |

A file-by-file description is in [docs/architecture.md](docs/architecture.md).
