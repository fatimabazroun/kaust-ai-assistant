# Exa architecture and repository guide

This document describes how Exa is built and what every folder and file in this repository does. For an overview
and the setup steps, see the [README](../README.md). For the reasons behind each design decision, see
[guide.md](guide.md). The diagrams are written in Mermaid, which GitHub displays as figures.

## Contents

1. [System overview](#1-system-overview)
2. [Features](#2-features)
3. [How a question is answered](#3-how-a-question-is-answered)
4. [Automated processes](#4-automated-processes): [when the documentation changes](#41-when-the-documentation-changes), [every month](#42-every-month-popular-questions), [every day](#43-every-day-security-and-usage-report)
5. [Endpoints](#5-endpoints)
6. [Repository guide, file by file](#6-repository-guide-file-by-file)
7. [Production practices in place](#7-production-practices-in-place)

## 1. System overview

```mermaid
flowchart LR
    subgraph Users
        W["Chat widget<br/>on docs.hpc.kaust.edu.sa"]
        M["Claude, VS Code, Cursor<br/>(MCP clients)"]
        K["KSL staff<br/>review page"]
    end

    subgraph Service["Exa service (FastAPI, api/app.py)"]
        G["Safety checks<br/>limits, rate limit, queue,<br/>leak check, link allow-list"]
        C["Answer cache<br/>repeated first questions"]
        R["Ready answers<br/>starter and popular questions"]
        F["Answer flow<br/>LangGraph, rag/graph.py"]
        L["Logs<br/>chat, security, feedback"]
    end

    subgraph Models["Models (GPU)"]
        V["vLLM: Qwen3.8-27B, 8-bit<br/>rewrite step and answers"]
        E["Granite embedder + BM25<br/>Qwen3-Reranker-4B"]
    end

    Q[("Qdrant<br/>ksl_docs: chunks,<br/>dense + BM25 vectors")]

    W -- "/chat/stream, /ready, /feedback" --> G
    M -- "/mcp (ask_ksl_docs)" --> G
    K -- "/admin/faq (admin key)" --> R
    G --> C --> F
    G --> R
    F --> E --> Q
    F --> V
    F --> L
```

| Part | Role |
|---|---|
| Chat widget | the chat window on the documentation site (plain JavaScript, no framework) |
| MCP server | lets Claude, VS Code and Cursor query the documentation through the same service |
| Exa service | receives questions, applies the safety checks, runs the answer flow and returns the reply |
| Answer flow | rewrites follow-up questions, searches the documentation and asks the model for the answer |
| Search | hybrid search (Granite vectors + BM25) followed by a reranker |
| Answer model | Qwen3.8-27B, served by vLLM in 8-bit (FP8), reasoning off |
| Qdrant | the database that holds the documentation chunks and their vectors |
| Review page | where KSL staff approve the ready answers for popular questions |

## 2. Features

![Exa on the documentation website](images/widget.png)

**What users see**

| Feature | What it does |
|---|---|
| Exa avatar and teaser | the avatar sits at the bottom right of the docs site; a short greeting appears once per visit |
| Popular and starter questions | a new chat shows this month's approved popular questions, or starter questions for new users |
| Streaming answers | the answer appears word by word; the avatar thinks while searching and talks while answering, and the colour line glows |
| Stop button | stops an answer while it is being written |
| Source cards | each answer lists the documentation pages it used |
| Commands with a copy button | commands are shown with a `$` prompt and can be copied in one click |
| Email draft | when the documentation does not cover a question, Exa prepares an email; "Send to" chooses the Ibex team, the Shaheen III team or general KSL support |
| Thumbs up or down | users rate each answer; the ratings feed the reports |
| Waiting message | when many people ask at once: "Lots of questions right now, one moment" |
| Privacy on close | after a period of inactivity Exa asks "Are you still there?" and then ends the chat; closing the chat deletes the conversation from the browser |
| Light and dark mode | a switch in the header |
| MCP connection | Claude, VS Code and Cursor can ask the documentation through the tool `ask_ksl_docs` |

**Behind the scenes**

| Feature | What it does |
|---|---|
| Follow-up rewrite | turns a follow-up such as "and on Shaheen III?" into a complete question before searching |
| Hybrid search and reranking | Granite vectors + BM25, then Qwen3-Reranker-4B keeps the best 5 sections |
| Quick refusal | clearly unrelated questions are refused at once, without using the model |
| Answer cache | a repeated first question is answered from memory, without search or model |
| Ready answers | approved answers for popular and starter questions are shown at once |
| Safety checks | size and rate limits, signed conversation history, leak check, secret filter, link allow-list (OWASP Top 10 for LLM Applications) |
| Logs and reports | review logs with secrets removed (kept 90 days), token counts and timings per answer, the security and usage report |
| Automatic updates | the search index follows every change to the documentation ([section 4](#4-automated-processes)) |

## 3. How a question is answered

```mermaid
sequenceDiagram
    participant U as Widget / MCP client
    participant A as Service + safety checks
    participant Ca as Answer cache
    participant Un as Rewrite step (Qwen)
    participant S as Search (hybrid + rerank)
    participant An as Answer (Qwen, streamed)

    U->>A: question (+ signed history)
    A->>A: size limits, rate limit, queue place, control tokens removed
    A->>Ca: has this first question been asked before?
    alt cached
        Ca-->>A: saved answer (no search, no model)
    else not cached
        A->>Un: classify or rewrite (question, greeting, thanks, unrelated, email request)
        alt not a question
            Un-->>A: fixed reply (no search)
        else a question
            Un->>S: self-contained question
            S->>S: 50 candidates (dense + BM25, RRF k = 2) -> rerank -> top 5 chunks
            alt no relevant chunk
                S-->>A: refusal (no model)
            else
                S->>An: instructions + question + 5 chunks
                An-->>U: answer, streamed as it is written
                An-->>A: finished answer + token counts
            end
        end
    end
    A->>A: leak check, link allow-list, source cards, helpdesk line
    A-->>U: checked reply, source cards, request ID (for feedback)
    A->>A: log (no IP addresses, secrets removed, kept 90 days)
```

**Conversation memory.** The service stores nothing between messages. The widget sends the conversation with each
question, and every earlier reply carries a signature from the service (HMAC), so edited history is rejected.

## 4. Automated processes

Exa has three processes that run on their own.

### 4.1 When the documentation changes

On every push to the KSL docs repository:

![What happens when the KSL documentation changes](images/docs_update.png)

The service always searches the name `ksl_docs`, which points to the live index, so the switch is instant and needs
no restart. The previous index is kept and can be switched back. Details and setup: [auto_update.md](auto_update.md).

#### How the documentation is cleaned

![How the documentation is cleaned](images/docs_cleaning.png)

Sphinx, the tool that builds the website, reads every page exactly as it is published. Instead of writing HTML,
Exa's own writer turns each element into clean text:

| In the documentation | In Exa's index |
|---|---|
| paragraphs and lists | plain text, lists as "- item" |
| code blocks | kept exactly as written |
| tables | one line per row, each cell with its column name, for example "Partition: dtn · Tenancy: exclusive" |
| notes and warnings | kept, starting with "Note:" or "Warning:" |
| links | the link text, plus the web address for external sites |
| images | their caption or description only |
| page menus | "Pages in this section: A; B; C" |
| comments, page metadata, link targets | removed |

The clean text is cut into sections of at most 1,024 tokens: small sections are joined with the next one, and a cut
never falls inside a table row or a line of code. Each section starts with its page title, section path and system
(Ibex, Shaheen III, both, or general), so search can tell the two systems apart.

#### How a change is applied

![How a documentation change is applied](images/change_detection.png)

### 4.2 Every month: popular questions

1. The most asked questions of the past month are collected from the review logs.
2. Exa drafts an answer for each.
3. KSL staff edit and approve them on the review page (`/admin/faq`).
4. Only approved answers appear under "Popular this month".

How to review and approve them, with a picture of the review page: [popular_questions.md](popular_questions.md).

### 4.3 Every day: security and usage report

A report from the logs: what the safety checks caught, refusals, thumbs up and down, and tokens used.

## 5. Endpoints

| Endpoint | Purpose |
|---|---|
| `POST /chat/stream` | answer a question, streamed as server-sent events (used by the widget) |
| `POST /chat` | answer a question in one response |
| `POST /email-draft` | prepare the support email for the selected team |
| `POST /feedback` | record thumbs up or down for an answer |
| `GET /faq` | the approved popular questions |
| `POST /ready` | the ready answer for a starter or popular question |
| `GET /admin/faq`, `GET /admin/faq/data` | the review page and its data (needs `KSL_ADMIN_TOKEN`) |
| `POST /admin/faq/build`, `POST /admin/faq/save` | make a new draft of ready answers, save the reviewed answers |
| `/mcp` | MCP server with the tool `ask_ksl_docs` |
| `GET /health` | service status |
| `/widget/` | the widget files (JavaScript, avatar, demo page) |

## 6. Repository guide, file by file

### Top level

| File | Contents |
|---|---|
| `README.md` | overview, setup and how to run |
| `AGENTS.md` | a short map for anyone, or any coding assistant, changing the repository |
| `pyproject.toml` | the package and its install options: `serve`, `models`, `update`, `tracking`, `pipelines`, `dev` |

### `configs/`: settings

| File | Contents |
|---|---|
| `assistant.yaml` | the service settings: search, model, limits, logging, ready answers; each can be overridden by the environment variable named next to it |
| `update_pipeline.yaml` | the automatic documentation update: paths, chunking and the retrieval check |
| `eval_text_metrics.yaml` | the text-overlap evaluation (BLEU, ROUGE, exact match, token F1) |

### `src/ksl_assistant/api/`: the web service

| File | Contents |
|---|---|
| `app.py` | the service: all endpoints, the request checks, the queue and the streaming of answers |
| `__main__.py` | starts the service: `python -m ksl_assistant.api --port 8000` |
| `settings.py` | reads `configs/assistant.yaml`, with environment variables taking priority |
| `answer_cache.py` | answers repeated first questions from memory, without search or model |
| `faq.py` | the popular questions and their ready answers; only answers approved by KSL staff are shown |
| `email_draft.py` | builds the support email draft for the selected team |
| `mcp_server.py` | the MCP server and its tool `ask_ksl_docs` |

### `src/ksl_assistant/rag/`: the answer flow

| File | Contents |
|---|---|
| `graph.py` | the conversation flow as a LangGraph graph: rewrite, search, answer |
| `assistant.py` | the building blocks the flow uses: the rewrite step, the prompt, the answer call |
| `postprocess.py` | the parts added around the model's answer: greeting, helpdesk line, source cards, closing line |

### `src/ksl_assistant/retrieval/`: search

| File | Contents |
|---|---|
| `search.py` | the search used by the service and the update check: question in, best chunks out |
| `hybrid.py` | hybrid search in Qdrant: Granite dense vectors + BM25 sparse vectors, fused with RRF (k = 2) |
| `reranker.py` | Qwen3-Reranker-4B, which re-scores the 50 candidates and keeps the top 5 |

### `src/ksl_assistant/llm/`: the answer model

| File | Contents |
|---|---|
| `models.py` | the answer model behind one interface: `vllm` (a vLLM server, used in production), `hf` (in the process, 4-bit) or `fake` (fixed answers for tests) |

### `src/ksl_assistant/prompts/`: the model's instructions

| File | Contents |
|---|---|
| `system_prompt_scope.txt` | the instructions in use: answer only from the chunks, cover both systems when none is named, give every item of a list, refuse questions about other organisations' systems, cite sources |
| `system_prompt.txt` | the earlier version without the scope and list rules, kept for comparison |
| `__init__.py` | `load(name)` returns a prompt's text; the history of each prompt and its benchmark results |

### `src/ksl_assistant/guardrails/`: safety

| File | Contents |
|---|---|
| `security.py` | input and output checks following the OWASP Top 10 for LLM Applications (2025); [security.md](security.md) maps each control to its risk |

### `src/ksl_assistant/chunking/`, `vectordb/`, `ingestion/`: the documentation pipeline

| File | Contents |
|---|---|
| `chunking/build_chunks.py` | turns the documentation into clean, labelled chunks |
| `chunking/ksl_sphinx_reader.py` | a Sphinx extension that reads the documentation the same way the website does |
| `vectordb/index.py` | loads chunks into a new Qdrant collection, set up like the tested one |
| `ingestion/update.py` | the automatic update: decides whether to skip, rebuild, switch or refuse |
| `ingestion/steps.py` | the work of each update stage |
| `ingestion/retrieval_check.py` | checks that a new index still finds the right pages before it is used |

### `src/ksl_assistant/insights/` and `observability/`: reports

| File | Contents |
|---|---|
| `insights/popular_questions.py` | the draft of "Popular this month", from the review logs |
| `insights/faq_build.py` | the monthly build of popular questions and ready answers for KSL review |
| `observability/security_report.py` | the daily security and usage report: what the checks caught, tokens, refusals, feedback |

### `src/ksl_assistant/ui/`: what users see

| File | Contents |
|---|---|
| `widget/ksl-chat.js` | the chat widget: panel, streaming answers, source cards, popular questions, email form |
| `widget/boopface-adapter.js` | connects the BoopFace avatar (skin 1920) to the widget's states |
| `widget/demo.html` | a test page that shows the widget |
| `widget/vendor/boopface/` | the BoopFace avatar library (v0.10.2, MIT licence), served from our own server instead of a CDN; not edited |
| `admin/faq_review.html` | the review page where KSL staff edit and approve ready answers |

### `src/ksl_assistant/utils/`: shared helpers

| File | Contents |
|---|---|
| `config.py` | loads the YAML settings files |
| `logging.py` | one logging format for the whole project |
| `seed.py` | fixes random seeds so runs can be repeated |

### `evaluation/`: measuring quality (not part of the running service)

| File | Contents |
|---|---|
| `checks.py` | the test job against the running service: search quality, test conversations, attacks, load |
| `load_test.py` | response times with many users at once |
| `smoke_test.py` | sends a few test questions and writes the replies to a file |
| `refusal_threshold.py` | sets the score below which a question is refused without the model |
| `text_metrics.py` | BLEU, ROUGE, exact match and token F1 |
| `mlflow_log.py` | logs test and benchmark results to MLflow |
| `benchmark/answer.py` | step 1: the 200 benchmark questions through the real answer flow |
| `benchmark/refusals.py` | step 2: which answers are refusals |
| `benchmark/faithfulness.py` | step 3: claim-by-claim faithfulness (Llama 3.1 70B) |
| `benchmark/correctness.py` | step 4: fact-by-fact correctness (Llama 3.3 70B) |
| `benchmark/quality.py` | answer relevancy and context precision, as in RAGAS |
| `benchmark/report.py` | one comparison table for one or more runs, with the questions that improved or declined |
| `benchmark/prompts/` | the judges' instructions |

### `data/`: test sets

| File | Contents |
|---|---|
| `benchmark/benchmark_questions.csv` | the 200 benchmark questions (184 answerable, 16 not covered by the documentation) |
| `check/retrieval_check.jsonl` | the 334 questions used to check search quality |
| `check/conversations.yaml` | the 200 test conversations: what Exa should do in each situation |
| `check/attacks.yaml` | the 100 attack prompts, grouped by OWASP risk |
| `check/out_of_scope_questions.jsonl` | the 40 clearly unrelated questions |
| `faq/` | the approved ready answers (`faq.json`, created by the review page) |

### `infrastructure/`: running it

| File | Contents |
|---|---|
| `slurm/serve_chatbot.sbatch` | starts the full chatbot on an Ibex GPU; with `TESTS=all` it runs the test job and ends |
| `slurm/benchmark.sbatch` | the 200-question benchmark in two phases: answers, then judge |
| `slurm/update_index.sbatch` | rebuilds the search index from the documentation |
| `slurm/eval_text_metrics.sbatch` | the text-overlap evaluation (CPU only) |
| `docker/Dockerfile` | the image for the service, the documentation update and the Kubeflow components |
| `docker/docker-compose.yml` | Qdrant, the service, the indexer and optionally vLLM on one GPU server |
| `docker/index_docs.sh`, `docker/update_index.sh` | run the indexer container, by hand or from the docs repository's workflow |
| `github/update-assistant.yml` | the workflow placed in the KSL docs repository to trigger the update on each push |
| `kubernetes/` | deployment files for Kubernetes and KServe (placeholders, not tested yet) |
| `kubeflow/components/` | Kubeflow Pipelines components, using the same code |

### `tests/`: automated tests (no GPU needed)

| File | What it tests |
|---|---|
| `test_api.py` | the web service with the fake model |
| `test_stream_faq.py` | streaming, source cards, popular questions and the monthly draft |
| `test_postprocess.py` | the parts added around the model's answer |
| `test_security.py` | the safety checks |
| `test_email_draft.py` | the support email draft |
| `test_mcp.py` | the MCP server |
| `test_tokens_cache.py` | token counts and the answer cache |
| `test_settings_models.py` | settings and the vLLM backend |
| `test_chunking.py` | the chunking rules |
| `test_index_and_check.py` | index, search and check with an in-memory Qdrant |
| `test_update.py` | the automatic update's decisions |
| `test_reranker_memory.py` | the reranker's scoring |
| `test_checks.py` | how the test job judges replies and counts Recall@5 and MRR |
| `test_benchmark.py` | the benchmark harness without models |
| `test_text_metrics.py` | the text-overlap metrics |
| `conftest.py` | shared test setup |

### `docs/`: documentation

| File | Contents |
|---|---|
| `architecture.md` | this document |
| `guide.md` | how Exa works, the design decisions and their results, tips |
| `deploy.md` | deployment on a server, HTTPS, MCP, ready answers, widget |
| `troubleshooting.md` | common problems and how to fix them |
| `popular_questions.md` | how KSL staff review and approve the popular questions |
| `decisions.md` | how each design decision was made, with the experiments |
| `deployment_architecture.md` | suggested production setup, hardware, cloud costs and future improvements |
| `images/` | the figures used in these documents |
| `auto_update.md` | the automatic documentation update |
| `security.md` | the safety controls, mapped to the OWASP Top 10 for LLM Applications |
| `adding_a_step.md` | how to add a new pipeline step |

## 7. Production practices in place

| Practice | In this project |
|---|---|
| Clean parsing before chunking | the documentation is read with Sphinx, the tool that builds the website |
| Chunk size tuned on real questions | chunk size and overlap chosen by Recall@K on the retrieval study's questions |
| Hybrid search | dense (Granite) + BM25 in Qdrant, fused with RRF |
| Retrieval for recall, reranking for precision | 50 candidates, Qwen3-Reranker-4B keeps the top 5 |
| Each stage evaluated separately | Recall@5 and MRR for search; faithfulness, correctness, relevancy and context precision for answers; refusals, test conversations, attacks and speed |
| No unnecessary work | greetings skip search and model; questions with no relevant chunk are refused without the model |
| No repeated work | ready answers for starter and popular questions; cache for repeated first questions |
| Safety in code, not only in the prompt | input limits, rate limits, queue, leak check, secret filter, link allow-list |
| Observability | request IDs, chat, security and feedback logs, tokens and timings per answer, daily report, results in MLflow |
| Model behind one interface | vLLM, in-process and fake models; switching is a setting, followed by the benchmark |
| Reproducible deployment | Docker images, pinned model revision, settings in `.env`, secrets only in the environment |
| Tested | automated tests that run without a GPU |
