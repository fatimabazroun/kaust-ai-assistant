# AGENTS.md: a short map for anyone (or any coding assistant) changing this repository

Read first: `docs/architecture.md` (the parts and the flow), `docs/guide.md` (how it works and why),
`docs/security.md` (controls that must stay).

| Where | What |
|---|---|
| `src/ksl_assistant/rag/graph.py` | The fixed flow: understand → search → quick refusal → answer |
| `src/ksl_assistant/rag/postprocess.py` | The app's own parts of a reply (refusals, helpdesk line, email tips) |
| `src/ksl_assistant/api/app.py` | The web service: `/chat`, `/chat/stream`, `/ready`, `/mcp`, the admin pages |
| `src/ksl_assistant/guardrails/security.py` | Every input and output safety check |
| `src/ksl_assistant/api/answer_cache.py`, `mcp_server.py` | Repeated first questions; the MCP tool `ask_ksl_docs` |
| `src/ksl_assistant/observability/` | The daily security and usage report |
| `src/ksl_assistant/prompts/system_prompt_scope.txt` | The answer instructions used in production |
| `src/ksl_assistant/ui/widget/` | The chat widget (plain JavaScript) and the BoopFace adapter |
| `src/ksl_assistant/ingestion/update.py` | Docs update: chunks → scan → new index → check → switch |
| `configs/assistant.yaml` | Settings (environment variables override them) |
| `evaluation/` | Tests of the running chatbot and the benchmark: not part of the service |
| `infrastructure/` | Docker, Kubernetes placeholders, Kubeflow, Ibex (Slurm) jobs |

Rules:
- Change the answer instructions, the model or the retrieval settings only together with a benchmark run
  (`infrastructure/slurm/benchmark.sbatch`, same judges), and record the numbers in `docs/guide.md`.
- Never give the model tools, never train on visitors' chats, never log IP addresses. The MCP server offers
  tools to other apps, not to the model: keep it to read-only tools that go through the same checks.
- Keep every check in `guardrails/security.py` on the path of `/chat`, `/chat/stream` and `/mcp`.
- Run `pytest -q` before pushing. Edit on a laptop, push, then pull on Ibex: never edit on Ibex.
