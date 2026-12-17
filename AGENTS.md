# AGENTS.md: a short map for anyone (or any coding assistant) changing this repository

Read first: `docs/guide.md` (how it works and why), `docs/security.md` (controls that must stay).

| Where | What |
|---|---|
| `src/ksl_assistant/rag/graph.py` | The fixed flow: understand → search → quick refusal → answer |
| `src/ksl_assistant/rag/postprocess.py` | The app's own parts of a reply (refusals, helpdesk line, email tips) |
| `src/ksl_assistant/api/app.py`, `security.py` | The web service and every security check |
| `src/ksl_assistant/prompts/system_prompt_scope.txt` | The answer instructions used in production |
| `src/ksl_assistant/ui/widget/` | The chat widget (plain JavaScript) and the BoopFace adapter |
| `src/ksl_assistant/ingestion/update.py` | Docs update: chunks → scan → new index → check → switch |
| `configs/assistant.yaml` | Settings (environment variables override them) |

Rules:
- Change the answer instructions, the model or the retrieval settings only together with a benchmark run
  (`scripts/slurm/benchmark.sbatch`, same judges), and record the numbers in `docs/guide.md`.
- Never give the model tools, never train on visitors' chats, never log IP addresses.
- Keep every check in `security.py` on the path of both `/chat` and `/chat/stream`.
- Run `pytest -q` before pushing. Edit on a laptop, push, then pull on Ibex: never edit on Ibex.
