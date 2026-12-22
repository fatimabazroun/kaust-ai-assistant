# Deploying the KSL Assistant

Everything is ready to run with Docker on one GPU server. What KSL needs to provide: **the server**, **a web address
with HTTPS** for the chatbot, and **two lines on the docs site**.

## What runs

| Container | What it does | Kept between restarts |
|---|---|---|
| `qdrant` | the search database (Qdrant 1.19.1), reachable only from the other containers | volume `qdrant_data` |
| `chatbot` | the web service + widget files on port 8000 (only on the server itself; the reverse proxy publishes it) | `../logs`, `../data/faq`, model cache |
| `indexer` | builds the search index from the docs, checks it, switches the chatbot to it, then exits | `../data/chunks`, `../logs` |
| `vllm` (optional) | a vLLM server for faster answers and several users at once | model cache |

## Server requirements

- Linux with an NVIDIA GPU: **A100 80 GB** recommended (tested). The chatbot needs ~31 GB with the in-process model
  (`KSL_BACKEND=hf`), plus ~9 GB while a docs update runs. vLLM with the full model needs an 80 GB GPU of its own.
- NVIDIA driver supporting CUDA 12.8, Docker with the Compose plugin, and the NVIDIA Container Toolkit.
- ~150 GB disk (models ~70 GB, image ~15 GB, index and logs small).
- Outbound HTTPS to Hugging Face (first start, to download the models) and to GitHub (the update runner).
- A reverse proxy with HTTPS in front of port 8000 (nginx, Apache or the existing KAUST web gateway).

## Steps

### 1. Get the code and the docs

```bash
git clone https://github.com/<org>/ksl-assistant.git /srv/ksl-assistant
git clone <the private docs repository> /srv/ksl-docs           # for the first index build
cd /srv/ksl-assistant
cp .env.example infrastructure/docker/.env
```

Fill in `infrastructure/docker/.env`:
- `KSL_HISTORY_SECRET`: `openssl rand -hex 32` (keep it; changing it only makes open chats lose their earlier context)
- `QDRANT_API_KEY` and `VLLM_API_KEY`: two more `openssl rand -hex 32` values (the search database and the model server answer only requests with these keys)
- `KSL_MODEL_REVISION`: the Qwen3.8-27B commit on Hugging Face (pin it, so a model update never changes answers unseen)
- `DOCS_PATH=/srv/ksl-docs`, `DOCS_SOURCE_SUBDIR=docs/source`
- `KSL_ALLOWED_ORIGINS=https://docs.hpc.kaust.edu.sa`, `KSL_TRUST_PROXY=1`

### 2. Build and fill the database

```bash
cd infrastructure/docker
docker compose build
docker compose up -d qdrant
docker compose run --rm indexer          # first build: reads the docs, builds and checks the index (~15 min)
cat ../logs/update/last_summary.md       # "Result: switched" and the check score (tested: 0.979)
```

The first run downloads the search models and the BM25 file into the cache volumes.

### 3. Start the chatbot

```bash
docker compose up -d chatbot
docker compose logs -f chatbot           # "Engine ready" after a few minutes (first start downloads Qwen)
curl -s http://127.0.0.1:8000/health     # {"status": "ok", ...}
```

Check it end to end (6 questions, streaming, 40 out-of-scope questions):

```bash
python3 evaluation/smoke_test.py --url http://127.0.0.1:8000 --out logs/smoke.md \
    --oos data/check/out_of_scope_questions.jsonl
```

### 4. Publish it with HTTPS

Point a name (for example `assistant.hpc.kaust.edu.sa`) at the server and proxy it to `127.0.0.1:8000`. Streaming
needs buffering off for `/chat/stream` (the service already sends `X-Accel-Buffering: no` for nginx). Example nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header X-Forwarded-For $remote_addr;   # one address: the service reads the last one
    proxy_read_timeout 300s;
    proxy_buffering off;
}
# the review page and its data: KAUST network only (replace with KAUST's address ranges)
location /admin/ {
    allow 10.0.0.0/8;
    deny all;
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

Set `KSL_MCP_ALLOWED_HOSTS` to the same name (`assistant.hpc.kaust.edu.sa`): the MCP endpoint refuses requests
for any other host name. The `location /` above already covers `/mcp`.

### 4a. Use it from Claude, VS Code or Cursor (MCP)

The chatbot is also an MCP server at `https://assistant.hpc.kaust.edu.sa/mcp`, with one tool, `ask_ksl_docs`
(`api/mcp_server.py`). Users add that address in their app: in Claude as a custom connector, in VS Code or Cursor
as an MCP server of type "http". Their AI then asks the KSL docs when it needs to, and gets the same answers and
sources as the widget. Calls use the same limits, queue, cache and checks as the widget, with their own rate limit
(`KSL_MCP_RATE_LIMIT_PER_MIN`, 30 per address: apps that connect through their maker's servers share a few
addresses). `KSL_MCP_ENABLED=0` turns it off. To try it locally: `npx @modelcontextprotocol/inspector`, then
connect to `http://127.0.0.1:8000/mcp`.

### 4b. Popular questions and ready answers (monthly)

Set `KSL_ADMIN_TOKEN` in `.env` (`openssl rand -hex 32`); without it the review page and the monthly build are off.
On the 1st of each month a cron job asks the running chatbot for fresh answers to last month's most asked questions
and to the starter questions, and writes the draft for review:

```cron
# crontab -e on the server (06:13 on the 1st of each month)
13 6 1 * * cd /opt/ksl-assistant/docker && docker compose run --rm indexer python -m ksl_assistant.insights.faq_build --api http://chatbot:8000 >> ../logs/faq_build.log 2>&1
```

To make a draft at any time (for example to test, or after a big docs change), press **Make a new draft now** on
the review page and pick last month's questions or this month so far; it runs inside the chatbot and the page fills
in when it is done (it groups similar questions by shared words; the monthly cron job uses the embedding model).

A KSL person then opens `https://assistant.hpc.kaust.edu.sa/admin/faq`, enters the admin key, edits questions and
answers, ticks the ones to show, and presses **Save approved**. Only ticked entries appear in the Popular tab and as
instant answers when clicked. To be emailed when a draft is ready, set `KSL_SMTP_HOST`, `KSL_SMTP_PORT`,
`KSL_NOTIFY_TO`, `KSL_NOTIFY_FROM` and `KSL_REVIEW_LINK` in `.env`; without them the page shows a banner instead.
After a docs update, ready answers whose docs chunks changed are taken offline and listed on the page until they
are approved again.

### 5. Add the widget to the docs site

Add before `</body>` in the docs theme's layout template (Sphinx: a `layout.html` override, or `html_js_files` in
`conf.py`):

```html
<script src="https://assistant.hpc.kaust.edu.sa/widget/boopface-adapter.js" defer></script>
<script src="https://assistant.hpc.kaust.edu.sa/widget/ksl-chat.js" defer></script>
<script>window.addEventListener("load", () => KSLChat.init({ apiUrl: "https://assistant.hpc.kaust.edu.sa" }));</script>
```

Options for `KSLChat.init`: `theme: "light"` (default dark), `teaser: false`, `suggestions: [...]` (starter questions).
If the docs site has a Content-Security-Policy, allow the assistant's address in `script-src` and `connect-src`.

### 6. Automatic updates from the docs repository

Set up the GitHub runner and the workflow: [auto_update.md](auto_update.md). After that, every push to the docs'
main branch updates the index within ~15 minutes, and only if the check passes.

### 7. Monthly "Popular this month"

Cron on the 1st of each month, then a person approves the draft (see [guide.md](guide.md#the-chat-widget)):

```cron
0 3 1 * * cd /srv/ksl-assistant/docker && docker compose exec -T chatbot python -m ksl_assistant.insights.popular_questions
```

It writes `data/faq/faq_draft_<month>.json` on the server. A KSL person edits it, sets `"approved": true` and saves it
as `data/faq/faq.json`; the widget shows it at once (no restart).

## Faster answers: vLLM (optional)

1. In `infrastructure/docker/.env`: `KSL_BACKEND=vllm`, `VLLM_VERSION=<a vLLM image version that supports Qwen3.8>`.
2. `docker compose --profile vllm up -d vllm` and wait for it to load, then `docker compose up -d chatbot`.

vLLM answers several visitors at once and streams faster. The answers were tested with the in-process model; run
the smoke test (and ideally the 200-question benchmark in the experiments repo) after switching.

## Looking after it

| What | Where |
|---|---|
| Is it up? | `curl -s http://127.0.0.1:8000/health`; the container health check does the same |
| Questions and answers (secrets removed, 90 days) | `logs/chatbot/chat_<date>.jsonl`; watch `kind` (refusal rate) and `flags` |
| Weekly security check | `docker compose exec chatbot python -m ksl_assistant.observability.security_report --days 7` (injection-like questions, leaks caught, secrets removed, rate limits) |
| A visitor reports a bad answer | Ask for the time, or the `X-Request-ID`; find its line in `logs/chatbot/chat_<date>.jsonl` (question, chunks, scores, flags) |
| Before each code update | `pip-audit -r requirements.txt` for known vulnerabilities in the packages |
| A docs update stopped as "flagged" | Read the chunks listed in `logs/update/last_summary.md`; if they are fine, rerun the update with `--accept-flagged` |
| Last docs update | `logs/update/last_summary.md`, and the GitHub run page |
| Go back to the previous docs build | [auto_update.md → Switching back](auto_update.md#switching-back-to-the-previous-build) |
| Update the code | `git pull && cd infrastructure/docker && docker compose build && docker compose up -d chatbot` |
| Change limits, origins, model | `infrastructure/docker/.env` (overrides `configs/assistant.yaml`), then `docker compose up -d chatbot` |

Security controls and settings to keep: [security.md](security.md).
