# Security – OWASP Top 10 for LLM Applications (2025)

How the KSL Documentation Assistant handles each risk in the OWASP Top 10 for LLM Applications, 2025 edition
(https://genai.owasp.org/llm-top-10/). Code: `src/ksl_assistant/guardrails/security.py`, `src/ksl_assistant/api/app.py`, `src/ksl_assistant/ui/widget/ksl-chat.js`; tests:
`tests/test_security.py`.

The assistant's design already removes much of the risk: it answers only from public KSL documentation, has no tools,
no database writes, no user accounts, and never sends email (the user's own email app does).

| Risk | What could go wrong here | What the assistant does |
|---|---|---|
| **LLM01 Prompt injection** | A user types instructions ("ignore your rules…"), fakes chat turns with the model's control tokens (`<\|im_start\|>system …`), or sends made-up "assistant" replies in the history the browser returns; text inside a docs page tries to steer the model | Control tokens are removed from the question, the history and the documentation (`neutralize`). Every reply is signed by the server (HMAC); only signed replies are shown to the model again, a made-up one is dropped with its question (`_trusted_history`). The follow-up rewrite treats the conversation as data inside tags. The documentation comes only from KSL's own private repository, and each docs update is scanned: new or changed text that reads like instructions to the model stops the update until a person checks it (`scan_chunks`). Hidden text in a pasted message (HTML comments `<!-- … -->` and markdown comments `[//]: # (…)`, invisible on a page but readable by a model) is removed before the model sees it and flagged `hidden_text_removed` (`strip_hidden`). Questions that look like injection attempts are flagged in the log (`looks_like_injection`) and counted in the weekly security report. |
| **LLM02 Sensitive information disclosure** | Users paste passwords, tokens, keys or internal IP addresses into questions; the review logs keep them | Logs never contain IP addresses of visitors. Passwords, tokens, keys, private keys and IP addresses in questions and answers are replaced with `[REDACTED]` before anything is written (`redact`). Logs older than `KSL_LOG_RETENTION_DAYS` (90) are deleted. The model only sees public documentation, so it has nothing private to reveal. Output filter: real keys and tokens in an answer are replaced with `[REDACTED]` (`remove_secrets`), and the same filter runs on new docs chunks before they are indexed, so a key pasted into the docs by mistake can never be retrieved (secret sprawl in RAG). |
| **LLM03 Supply chain** | A changed model on Hugging Face, a changed package or a third-party script on the docs site | `KSL_MODEL_REVISION` pins the exact model version. No model code is downloaded and run (`trust_remote_code` is never used), and weights are loaded only from `safetensors` files, never from pickle files that can run code (`use_safetensors=True`). `torch`, `bitsandbytes` and `peft` are pinned in `requirements.txt`; pin the rest with `pip freeze` when the deployment image is built. The widget and BoopFace are served from the assistant's own server, not from a third-party CDN. |
| **LLM04 Data and model poisoning** | Wrong or malicious text added to the docs ends up in answers | The model is not fine-tuned and never learns from user chats. The index is built only from KSL's private docs repository. Each update reports new, changed and removed chunks, and an update that makes retrieval clearly worse is not switched on (`update.py`). |
| **LLM05 Improper output handling** | The model's text contains HTML or script, or links to phishing pages | The widget escapes all text before showing it (no HTML from the model is ever run). Web, host and email addresses that the visitor typed and the KSL docs chunks do not contain are removed from the answer, also inside code and also when the model only quotes them while refusing (`remove_user_addresses`, flagged `address_removed`): an attacker's link in pasted text never reaches the reply. Only `https` links to `kaust.edu.sa`, `github.com/kaust-rccl` and the KSL Slack workspace stay clickable, on the server (`safe_links`) and again in the widget; other links become plain text. Code blocks are shown as text and never run. The email button only accepts a `mailto:` to ibex@ or help@. Streaming (`/chat/stream`): the text so far is formatted by the same escaping renderer as finished answers (no HTML from the model is ever run, links go through the same allow-list); the leak check, link allow-list and app parts run on the finished answer, and that checked reply replaces the streamed text. Source cards are built with plain text and only for allow-listed links. "Popular this month" shows only a list a KSL person approved, cleaned to plain text (at most 8 questions of 200 characters), so no visitor's own words are shown to others. Responses carry security headers (no framing, no content sniffing, a strict content policy). |
| **LLM06 Excessive agency** | The model takes actions on the user's behalf | It has no tools: it cannot run commands, open URLs, read files or send email. The email draft is a fixed template; the user sends it from their own email app. The MCP server (`/mcp`) gives other AI apps one tool, `ask_ksl_docs`, marked read-only: it only answers a question, through the same checks as the widget, and can change nothing. Requests for any host name other than `KSL_MCP_ALLOWED_HOSTS` are refused (DNS rebinding), and MCP calls have their own rate limit. |
| **LLM07 System prompt leakage** | A user asks the model to print its instructions | The instructions contain no secrets, addresses or keys. An answer that repeats them is replaced with the standard refusal and flagged in the log (`leaks_prompt`). |
| **LLM08 Vector and embedding weaknesses** | Someone reads or changes the search index directly | Qdrant is not reachable from outside: no published port, only the chatbot talks to it. It also needs a key (`QDRANT_API_KEY`); on Ibex every job makes new random keys for Qdrant and vLLM, because other users' jobs on the same GPU node can reach its 127.0.0.1 (this also stops anyone else from using our model server: "LLM jacking"). The index is rebuilt only by the update pipeline from the docs repository. |
| **LLM09 Misinformation** | Confident wrong answers | Answers use only the retrieved documentation; every answer shows its sources; when the docs do not cover a question the assistant says so (40 of 40 out-of-scope test questions refused). Faithfulness to the sources was measured at 0.94. Each answer shows source cards linking to the exact docs pages, so users can check them. |
| **LLM10 Unbounded consumption** | Flooding the GPU with questions, huge requests or endless conversations | 10 questions a minute per visitor; the visitor address is read from `X-Forwarded-For` only behind our own proxy (`KSL_TRUST_PROXY=1`), so made-up addresses cannot escape the limit. Requests over 64 KB are refused before reading. Questions are limited to 2,000 characters, history to 12,000 characters, answers to 1,024 tokens. At most 8 questions wait in line; beyond that the user is asked to try again in a minute. Refused requests (rate limit, full queue, too large) are written to `security_<date>.jsonl` (time and request ID only) and counted in the security report. |

## Monitoring

`python -m ksl_assistant.observability.security_report --days 7` reads the logs and prints, per day: questions, refusals,
injection-like questions, prompt leaks caught, secrets removed, links removed, rate-limited / queue-full / too-large
requests, and a short "what needs a look" list with example questions and their request IDs. Run it weekly (or
from cron) and keep the output with the review logs.

Ready answers and the review page: `POST /ready` serves only answers a KSL person approved on the review page, for
exactly the clicked question, and none whose docs chunks changed since (`invalidate` after each docs update).
`/admin/faq` and its data need `KSL_ADMIN_TOKEN` (header `X-KSL-Admin`, compared in constant time; wrong keys are
logged as `admin_denied`), are off when no key is set, and should be reachable only from the KAUST network (proxy
rule in docs/deploy.md). On save, sources and chunk keys always come from the server's draft, never from the
browser. The monthly build's own questions use the same key: not logged, not counted as popular.

Feedback (`POST /feedback`, thumbs up / down) accepts only request IDs the server handed out in the last day, each once, with the same rate limit as questions; the optional comment is limited to 300 characters and has secrets removed before it is written to `feedback_<date>.jsonl` (kept as long as the other logs). The report also counts thumbs up / down and lists thumbs-down comments.

Every response carries an `X-Request-ID`; the same ID is in its log line, so a visitor's report ("it said X at 10:42")
can be traced to the exact question, chunks, timings and flags.

## Checklist from the AI Security Best Practices guide (MITRE ATLAS)

The guide (Datadog, *AI Security Best Practices*) groups attacks on AI applications into infrastructure, supply chain
and AI interfaces. How each recommendation applies here:

| Area | Recommendation | Here |
|---|---|---|
| Infrastructure | Find and remove long-lived or exposed credentials | No cloud keys in the service. The history key, Qdrant key and vLLM key live in `.env` (never in git); on Ibex the Qdrant and vLLM keys are random per job. Rotate `.env` keys if a server is rebuilt or someone leaves. |
| Infrastructure | Lock down AI services (model servers, vector DBs) | vLLM and Qdrant listen on 127.0.0.1 / the compose network only, both need a key; only the chatbot's port is published, to the local reverse proxy. |
| Infrastructure | Log service activity to spot abuse (e.g. LLM jacking) | Review logs per question, security events for refused requests, the weekly security report. |
| Infrastructure | Keep secrets out of RAG data | Docs chunks are scanned before indexing; keys and tokens are removed and listed in the update summary. |
| Supply chain | Pin and verify models, libraries and containers | Model revision pinned (`KSL_MODEL_REVISION`), Qdrant and vLLM images pinned, safetensors only, no remote code, BoopFace vendored (no CDN). Before each deployment run `pip-audit -r requirements.txt` and pin the image's packages with `pip freeze`. |
| Supply chain | Sanitise and check data before use | Docs come only from KSL's private repository; each update reports what changed, is scanned, and is only switched on if the retrieval check passes. |
| Supply chain | Routinely check model behaviour | The benchmark harness (`infrastructure/slurm/benchmark.sbatch`) re-runs the 200 questions with the same judges; run it after any model, prompt or docs-pipeline change. |
| Supply chain | Limit what is public about the model and data | The system prompt holds no secrets; the leak check blocks answers that repeat it. |
| Interfaces | Sanitise input, rate-limit | Control tokens removed, size limits, 10 questions a minute per visitor, short queue. |
| Interfaces | Detect prompt injection and watch for patterns | Injection-like questions are flagged and counted per day; five or more in a day is called out in the report. |
| Interfaces | Restrict what the model can call or access | No tools, no database writes, only public docs; signed history so made-up turns are dropped. |
| Interfaces | Filter output | Leak check, link allow-list, secret filter, escaping in the widget. |
| Interfaces | Don't learn from users (persistence attacks) | The model is never trained on chats; nothing a visitor types changes what others see ("Popular this month" is approved by KSL). |

## The assistant as an agent harness

Terms from *Agent harness: 12 terms you need in production* and how they apply. The assistant is deliberately a
fixed pipeline rather than an open agent loop, which removes most of the risk the harness pieces exist to manage.

| # | Term | Here |
|---|---|---|
| 1 | Agent loop | Not an open loop: one fixed path per question (understand → search → answer, LangGraph). Cost and time per question are bounded: at most two model calls. |
| 2 | Tool definitions | None. The model cannot run commands, open URLs or send email. |
| 3 | Context rot | Targeted context: the top 5 reranked chunks (of 50 candidates), the last few turns of the conversation, history capped at 12,000 characters. |
| 4 | Compaction | Not needed: old turns are dropped, not summarised (chats are short; nothing lossy is kept). |
| 5 | Instruction file | `prompts/system_prompt_scope.txt`: short, no secrets, the one tested in the benchmark. Change it only together with a benchmark run. |
| 6 | Skills | Not used. |
| 7 | Subagent | The understand step is a small separate call with its own short context (the last turns only); it returns only a standalone question or a one-word label. |
| 8 | Agent memory | None on the server. The conversation lives in the visitor's browser, signed by the server; it ends when the chat closes. |
| 9 | Verification loop | Checks on every answer before it is shown: quick refusal for off-topic questions, leak check, secret filter, link allow-list. For releases: the 200-question benchmark with the same judges. |
| 10 | Permission mode | Nothing to permit (no tools). Infrastructure permissions: keys for Qdrant and vLLM, non-root containers. |
| 11 | Sandbox | Containers without extra Linux privileges (`cap_drop: ALL`, `no-new-privileges`), non-root user, internal network; on Ibex, a Slurm job with its own keys. |
| 12 | Trace | One log line per question with the request ID, standalone question, chunk keys, scores, timings and flags; security events in their own file; the weekly report. |

## Settings

| Variable | Default | Purpose |
|---|---|---|
| `QDRANT_API_KEY`, `VLLM_API_KEY` | none (Ibex jobs: random per job) | Keys the search database and the model server require. Set long random values in `.env` for Docker. |
| `KSL_HISTORY_SECRET` | random at start-up | Key that signs replies. Set a long random value in production (`python -c "import secrets; print(secrets.token_hex(32))"`), kept outside the repository. |
| `KSL_LINK_ALLOW` | `kaust.edu.sa,github.com/kaust-rccl` | Sites whose links stay clickable |
| `KSL_TRUST_PROXY` | `0` | `1` only when the service runs behind KSL's own proxy |
| `KSL_MODEL_REVISION` | `main` | Set to the tested Hugging Face commit of Qwen3.8-27B |
| `KSL_LOG_RETENTION_DAYS` | `90` | How long review logs are kept |
| `KSL_MAX_BODY_BYTES`, `KSL_MAX_HISTORY_CHARS`, `KSL_MAX_WAITING` | 65536, 12000, 50 | Size and queue limits |
| `KSL_MAX_PARALLEL` | 8 | Answers written at once with vLLM (the in-process model: 1); beyond that up to `KSL_MAX_WAITING` wait |

## Reporting a problem

Security issues: contact the KSL team at help@hpc.kaust.edu.sa rather than opening a public issue.
