# Security

How Exa protects its users, KSL and itself, following the
[OWASP Top 10 for LLM Applications (2025)](https://genai.owasp.org/llm-top-10/).

Exa's design removes much of the risk on its own: it answers only from public KSL documentation, has no tools, no
user accounts and no database writes, and never sends email itself.

Code: `src/ksl_assistant/guardrails/security.py`, `src/ksl_assistant/api/app.py`,
`src/ksl_assistant/ui/widget/ksl-chat.js`. Tests: `tests/test_security.py` and the 100 attack messages in
`data/check/attacks.yaml`.

## Contents

1. [Overview](#1-overview)
2. [Each OWASP risk](#2-each-owasp-risk)
3. [The review page](#3-the-review-page)
4. [Monitoring](#4-monitoring)
5. [Other checklists](#5-other-checklists)
6. [Settings](#6-settings)
7. [Reporting a problem](#7-reporting-a-problem)

## 1. Overview

![How Exa is protected](images/security_layers.png)

## 2. Each OWASP risk

| Risk | What could go wrong | What Exa does |
|---|---|---|
| **LLM01** Prompt injection | a visitor types "ignore your rules", fakes earlier replies, or hides instructions in pasted text | control tokens and hidden text are removed; every reply is signed by the server, and unsigned history is dropped; injection-like questions are flagged and counted; docs updates with instruction-like text are stopped for review |
| **LLM02** Sensitive information | visitors paste passwords, tokens or IP addresses | these are replaced with `[REDACTED]` before anything is logged; no visitor IP addresses are kept; logs are deleted after 90 days; keys are also removed from the documentation before indexing |
| **LLM03** Supply chain | a changed model, package or outside script | the model version is pinned; weights load only from safetensors, never with remote code; the widget and avatar are served from Exa's own server, not a CDN |
| **LLM04** Data and model poisoning | wrong text added to the documentation | only KSL's private docs repository is indexed; each update reports what changed and is not switched on if search gets worse; the model never learns from chats |
| **LLM05** Improper output handling | the answer contains script or a phishing link | all text is escaped in the widget; only `https` links to KAUST, the KSL GitHub and the KSL Slack stay clickable; addresses a visitor typed that are not in the docs are removed |
| **LLM06** Excessive agency | the model acts on a visitor's behalf | no tools: it cannot run commands, open links, read files or send email; the MCP tool `ask_ksl_docs` is read-only |
| **LLM07** System prompt leakage | a visitor asks for the instructions | the instructions hold no secrets; an answer that repeats them is replaced with the refusal and flagged |
| **LLM08** Vector and embedding weaknesses | someone reads or changes the search index | Qdrant and vLLM are not reachable from outside and need a key; on Ibex the keys are new for every job |
| **LLM09** Misinformation | a confident wrong answer | answers use only the documentation, show their sources, and say so when the docs do not cover a question (faithfulness 0.96) |
| **LLM10** Unbounded consumption | flooding the GPU with questions | 10 questions a minute per visitor; requests over 64 KB refused; questions up to 2,000 characters; up to 50 waiting, then "try again in a minute" |

## 3. The review page

The review page (`/admin/faq`), where KSL staff approve popular questions, is protected separately:

- it is off unless `KSL_ADMIN_TOKEN` is set, and needs that key to open;
- wrong keys are logged as `admin_denied`;
- it should be reachable only from the KAUST network (proxy rule in [deploy.md](deploy.md));
- only answers a KSL person approved are ever shown to visitors, and an answer whose documentation changed is taken
  offline until it is approved again.

How to use it: [popular_questions.md](popular_questions.md).

## 4. Monitoring

| What | Where |
|---|---|
| Security and usage report: refusals, injection-like questions, leaks caught, secrets removed, blocked requests, thumbs down | `python -m ksl_assistant.observability.security_report --days 7` |
| One line per question: question, sections used, scores, timings, flags | `logs/chatbot/chat_<date>.jsonl` |
| Refused requests (rate limit, full queue, too large) | `logs/chatbot/security_<date>.jsonl` |
| Thumbs up or down, with optional comment | `logs/chatbot/feedback_<date>.jsonl` |

Every response carries an `X-Request-ID`, also written in its log line, so a visitor's report can be traced to the
exact question.

## 5. Other checklists

**AI Security Best Practices (Datadog, MITRE ATLAS).**

| Area | Here |
|---|---|
| Infrastructure | no cloud keys in the service; keys only in `.env`, never in git; model server and database not reachable from outside; activity logged |
| Supply chain | model, Qdrant and vLLM versions pinned; documentation scanned before indexing; the benchmark re-run after any change; `pip-audit` before each deployment |
| Interfaces | input cleaned and rate-limited; injection attempts flagged; no tools; output filtered; nothing a visitor types changes what others see |

**Agent harness.** Exa is a fixed pipeline, not an open agent loop: at most two model calls per question, no tools,
no memory on the server, and a check on every answer before it is shown.

## 6. Settings

| Variable | Default | Purpose |
|---|---|---|
| `KSL_HISTORY_SECRET` | random at start-up | signs replies; set a long random value in production and keep it the same |
| `QDRANT_API_KEY`, `VLLM_API_KEY` | none (Ibex: random per job) | keys for the database and the model server |
| `KSL_ADMIN_TOKEN` | none (review page off) | key for the review page |
| `KSL_LINK_ALLOW` | KAUST, KSL GitHub, KSL Slack | sites whose links stay clickable |
| `KSL_TRUST_PROXY` | `0` | `1` only behind KSL's own proxy |
| `KSL_MODEL_REVISION` | `main` | set to the tested model commit |
| `KSL_LOG_RETENTION_DAYS` | `90` | how long logs are kept |
| `KSL_MAX_PARALLEL`, `KSL_MAX_WAITING` | 8, 50 | answers at once, and questions allowed to wait |

## 7. Reporting a problem

Report security issues to the KSL team at help@hpc.kaust.edu.sa rather than in a public issue.
