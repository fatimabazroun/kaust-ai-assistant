# Security – OWASP Top 10 for LLM Applications (2025)

How the KSL Documentation Assistant handles each risk in the OWASP Top 10 for LLM Applications, 2025 edition
(https://genai.owasp.org/llm-top-10/). Code: `src/ksl_assistant/api/security.py`, `src/ksl_assistant/api/app.py`, `src/ksl_assistant/ui/widget/ksl-chat.js`; tests:
`tests/test_security.py`.

The assistant's design already removes much of the risk: it answers only from public KSL documentation, has no tools,
no database writes, no user accounts, and never sends email (the user's own email app does).

| Risk | What could go wrong here | What the assistant does |
|---|---|---|
| **LLM01 Prompt injection** | A user types instructions ("ignore your rules…"), fakes chat turns with the model's control tokens (`<\|im_start\|>system …`), or sends made-up "assistant" replies in the history the browser returns; text inside a docs page tries to steer the model | Control tokens are removed from the question, the history and the documentation (`neutralize`). Every reply is signed by the server (HMAC); only signed replies are shown to the model again, a made-up one is dropped with its question (`_trusted_history`). The follow-up rewrite treats the conversation as data inside tags. The documentation comes only from KSL's own private repository. |
| **LLM02 Sensitive information disclosure** | Users paste passwords, tokens, keys or internal IP addresses into questions; the review logs keep them | Logs never contain IP addresses of visitors. Passwords, tokens, keys, private keys and IP addresses in questions and answers are replaced with `[REDACTED]` before anything is written (`redact`). Logs older than `KSL_LOG_RETENTION_DAYS` (90) are deleted. The model only sees public documentation, so it has nothing private to reveal. |
| **LLM03 Supply chain** | A changed model on Hugging Face, a changed package or a third-party script on the docs site | `KSL_MODEL_REVISION` pins the exact model version. No model code is downloaded and run (`trust_remote_code` is never used). `torch`, `bitsandbytes` and `peft` are pinned in `requirements.txt`; pin the rest with `pip freeze` when the deployment image is built. The widget and BoopFace are served from the assistant's own server, not from a third-party CDN. |
| **LLM04 Data and model poisoning** | Wrong or malicious text added to the docs ends up in answers | The model is not fine-tuned and never learns from user chats. The index is built only from KSL's private docs repository. Each update reports new, changed and removed chunks, and an update that makes retrieval clearly worse is not switched on (`update.py`). |
| **LLM05 Improper output handling** | The model's text contains HTML or script, or links to phishing pages | The widget escapes all text before showing it (no HTML from the model is ever run). Only `https` links to `kaust.edu.sa` and `github.com/kaust-rccl` stay clickable, on the server (`safe_links`) and again in the widget; other links become plain text. Code blocks are shown as text and never run. The email button only accepts a `mailto:` to ibex@ or help@. Streaming (`/chat/stream`): the text so far is formatted by the same escaping renderer as finished answers (no HTML from the model is ever run, links go through the same allow-list); the leak check, link allow-list and app parts run on the finished answer, and that checked reply replaces the streamed text. Source cards are built with plain text and only for allow-listed links. "Popular this month" shows only a list a KSL person approved, cleaned to plain text (at most 8 questions of 200 characters), so no visitor's own words are shown to others. Responses carry security headers (no framing, no content sniffing, a strict content policy). |
| **LLM06 Excessive agency** | The model takes actions on the user's behalf | It has no tools: it cannot run commands, open URLs, read files or send email. The email draft is a fixed template; the user sends it from their own email app. |
| **LLM07 System prompt leakage** | A user asks the model to print its instructions | The instructions contain no secrets, addresses or keys. An answer that repeats them is replaced with the standard refusal and flagged in the log (`leaks_prompt`). |
| **LLM08 Vector and embedding weaknesses** | Someone reads or changes the search index directly | Qdrant is not reachable from outside: no published port, only the chatbot talks to it. The index is rebuilt only by the update pipeline from the docs repository. |
| **LLM09 Misinformation** | Confident wrong answers | Answers use only the retrieved documentation; every answer shows its sources; when the docs do not cover a question the assistant says so (40 of 40 out-of-scope test questions refused). Faithfulness to the sources was measured at 0.94. Each answer shows source cards linking to the exact docs pages, so users can check them. |
| **LLM10 Unbounded consumption** | Flooding the GPU with questions, huge requests or endless conversations | 10 questions a minute per visitor; the visitor address is read from `X-Forwarded-For` only behind our own proxy (`KSL_TRUST_PROXY=1`), so made-up addresses cannot escape the limit. Requests over 64 KB are refused before reading. Questions are limited to 2,000 characters, history to 12,000 characters, answers to 1,024 tokens. At most 8 questions wait in line; beyond that the user is asked to try again in a minute. |

## Settings

| Variable | Default | Purpose |
|---|---|---|
| `KSL_HISTORY_SECRET` | random at start-up | Key that signs replies. Set a long random value in production (`python -c "import secrets; print(secrets.token_hex(32))"`), kept outside the repository. |
| `KSL_LINK_ALLOW` | `kaust.edu.sa,github.com/kaust-rccl` | Sites whose links stay clickable |
| `KSL_TRUST_PROXY` | `0` | `1` only when the service runs behind KSL's own proxy |
| `KSL_MODEL_REVISION` | `main` | Set to the tested Hugging Face commit of Qwen3.8-27B |
| `KSL_LOG_RETENTION_DAYS` | `90` | How long review logs are kept |
| `KSL_MAX_BODY_BYTES`, `KSL_MAX_HISTORY_CHARS`, `KSL_MAX_WAITING` | 65536, 12000, 8 | Size and queue limits |

## Reporting a problem

Security issues: contact the KSL team at help@hpc.kaust.edu.sa rather than opening a public issue.
