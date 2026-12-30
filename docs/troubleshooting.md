# Troubleshooting

Common problems and how to fix them. If a problem is not listed here, check the logs named in
[deploy.md, Looking after it](deploy.md#looking-after-it).

## On Ibex

| Problem | Cause | Fix |
|---|---|---|
| The job stays in `PD` with `ReqNodeNotAvail` | the GPU nodes are reserved or busy; this is not an error | wait, or ask for less time so it can start sooner: `scontrol update JobId=<job> TimeLimit=01:00:00`. `squeue --start -u $USER` shows the expected start |
| `grep -A8 "1. On your Mac" …` shows nothing | the models are still loading | wait about 3 minutes after the job starts, then run it again |
| The page at `http://localhost:8000` does not open | the SSH tunnel is not running | run the printed `ssh -N -L …` command in a terminal on your own computer and leave it open while you use the chatbot |
| The GPU is not found, or torch reports no CUDA | the wrong torch build, or the Python module's `PYTHONPATH` | use torch 2.11.0+cu128, and run `unset PYTHONPATH` after `module load python/...` |
| A model download fails inside a job | Ibex jobs have no internet | download the models on the login node first (into `HF_HOME`) |
| Ollama or the model cannot see the GPU on one node | a known bad node | avoid `gpu203-02-r` (`--exclude=gpu203-02-r`) |
| Qdrant does not start, or reports a lock | another Qdrant server uses the same data folder | stop the other job first; never run two Qdrant servers on one folder |

## The chatbot

| Problem | Cause | Fix |
|---|---|---|
| `/health` does not answer | the service is not running or still loading | `docker compose logs -f chatbot` and wait for "Engine ready" |
| Answers never start | the model server is not ready | `docker compose logs -f vllm`; start the chatbot only after vLLM has loaded |
| "Lots of questions right now" stays for a long time | all answer slots are in use | check the load with the load test; raise `KSL_MAX_PARALLEL` if the GPU has room, or add a second GPU ([deployment_architecture.md](deployment_architecture.md#7-growing-with-demand)) |
| Open chats lose their earlier context after a restart | `KSL_HISTORY_SECRET` is not set, so a new key is made at each start | set it in `.env` and keep it the same |
| A visitor reports a wrong answer | | ask for the time or the request ID, then find the line in `logs/chatbot/chat_<date>.jsonl` (question, sections used, scores, flags) |
| A good link is shown as plain text | the site is not on the allow-list | add it to `KSL_LINK_ALLOW` if it is safe to link |

## The widget

| Problem | Cause | Fix |
|---|---|---|
| The widget does not appear on the docs site | the two script lines are missing, or the site's Content-Security-Policy blocks them | check [deploy.md, step 5](deploy.md#5-add-the-widget-to-the-docs-site); allow Exa's address in `script-src` and `connect-src` |
| The widget appears but every question fails | the docs site's address is not allowed | set `KSL_ALLOWED_ORIGINS=https://docs.hpc.kaust.edu.sa` |
| The Popular tab is empty | no list has been approved yet | approve questions on the review page ([popular_questions.md](popular_questions.md)) |
| A popular question no longer answers at once | its documentation changed, so it needs re-checking | approve it again on the review page ("Need re-check") |

## Documentation updates

| Problem | Cause | Fix |
|---|---|---|
| The update stopped as "flagged" | new text in the docs reads like instructions to the model | read the sections listed in `logs/update/last_summary.md`; if they are fine, run the update again with `--accept-flagged` |
| The update was "not switched" | the new index found clearly fewer right pages in the test | the live index stays; read the summary, fix the docs change, and push again |
| A wrong update went live | | switch back to the previous build ([auto_update.md](auto_update.md#switching-back-to-the-previous-build)) |
| Nothing happens after a push | the runner is offline, or the push was not to `main` | check the runner service on the server and the docs repository's **Actions** page |

## Other

| Problem | Cause | Fix |
|---|---|---|
| The review page says it is off | `KSL_ADMIN_TOKEN` is not set | set it in `.env` and restart the chatbot |
| MCP clients cannot connect | the host name is not allowed | set `KSL_MCP_ALLOWED_HOSTS` to Exa's public name |
| Answers changed after a model update | the model version was not pinned | set `KSL_MODEL_REVISION` to the tested commit, then run the benchmark |
