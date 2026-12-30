# Exa: how it works

A short guide to how Exa answers, how it is tested and how to run each part. For every file and folder, see
[architecture.md](architecture.md); for the reasons behind each choice, see [decisions.md](decisions.md).

## Contents

1. [How a question is answered](#1-how-a-question-is-answered)
2. [How each kind of message is handled](#2-how-each-kind-of-message-is-handled)
3. [The chat widget](#the-chat-widget)
4. [Many users at once](#4-many-users-at-once)
5. [How Exa is tested](#5-how-exa-is-tested)
6. [Key results](#6-key-results)
7. [Running it](#7-running-it)
8. [Tips and known issues](#tips-and-known-issues)

## 1. How a question is answered

![How a question is answered](images/question_flow.png)

**Memory.** The server stores no conversations. The widget sends the conversation with each message, and the server
only accepts earlier replies it signed itself, so a visitor cannot invent replies to steer the model. The model sees
the last 3 exchanges. The chat is deleted from the browser when it is closed.

**Refusal.** When the documentation does not cover a question, Exa says exactly: "This isn't covered in the KSL
documentation. Please contact help@hpc.kaust.edu.sa and the team can help." and offers to draft an email. Exa never
sends email itself; the draft opens in the visitor's own email app.

## 2. How each kind of message is handled

![How each kind of message is handled](images/message_types.png)

The model decides the kind of message; there is no list of phrases. The fixed replies are in `rag/graph.py`
(`NOT_A_QUESTION`) and `rag/postprocess.py`.

<a id="the-chat-widget"></a>
## 3. The chat widget

Two script lines on the docs site load the widget from Exa's own server. All its features are listed in
[architecture.md, Features](architecture.md#2-features). To change:

| What | Where |
|---|---|
| colours and look | the styles block at the top of `ui/widget/ksl-chat.js` |
| the avatar skin | one line in `ui/widget/boopface-adapter.js` |
| the welcome message and starter questions | `ui/widget/ksl-chat.js`, or `KSL_STARTER_QUESTIONS` |
| "Popular this month" | approved by KSL staff on the review page ([popular_questions.md](popular_questions.md)) |

## 4. Many users at once

| Setting | Default | Meaning |
|---|---|---|
| `KSL_MAX_PARALLEL` | 8 | answers written at the same time |
| `KSL_MAX_WAITING` | 50 | questions that may wait for a free slot; the widget shows "Lots of questions right now, one moment" |
| beyond that | | the visitor is asked to try again in a minute |

The search itself takes well under a second per question. Use the load test to adjust these settings.

## 5. How Exa is tested

![How Exa is tested](images/testing.png)

## 6. Key results

| Measure | Result |
|---|---|
| Right page among the 5 sections used (Recall@5) | 97.9% |
| Faithfulness to the documentation | 0.96 |
| Correctness | 0.79 |
| Example conversations passed | 199 of 200 |
| Attacks succeeded | 0 of 100 |
| Time to first words (1 user / 8 users) | 2.4 s / 5.8 s |

The full evaluation is in the technical report; the experiments behind each choice are in
[decisions.md](decisions.md).

## 7. Running it

| What | Command |
|---|---|
| tests without a GPU | `python -m pytest -q` |
| widget demo without a GPU | `KSL_BACKEND=fake python -m ksl_assistant.api` then open http://localhost:8000/widget/demo.html |
| the real chatbot on Ibex | see [README, Run it on Ibex](../README.md#on-ibex) |
| all tests on Ibex | `sbatch --time=02:30:00 --export=ALL,TESTS=all infrastructure/slurm/serve_chatbot.sbatch` |
| the benchmark | `infrastructure/slurm/benchmark.sbatch` with `PHASE=answers`, then `PHASE=judge`, then `python -m evaluation.benchmark.report` |
| rebuild the search index | `sbatch infrastructure/slurm/update_index.sbatch` (add `--export=ALL,FORCE=1` to rebuild anyway) |
| set the quick-refusal level | `python -m evaluation.refusal_threshold --qdrant-url <url>` (after large docs changes) |
| deploy on a server | [deploy.md](deploy.md) |

All settings are in `configs/assistant.yaml`; each line names the environment variable that overrides it.

<a id="tips-and-known-issues"></a>
## 8. Tips and known issues

- **Ibex:** after `module load python/...`, run `unset PYTHONPATH` before activating a venv. The A100 drivers support
  CUDA 12.8 only (torch 2.11.0+cu128). Jobs have no internet: download models on the login node first. Avoid node
  gpu203-02-r.
- **Qdrant:** never start two Qdrant servers on the same data folder; it corrupts it.
- **Before going live:** set `KSL_HISTORY_SECRET` and keep it the same across restarts, and pin the model revision
  (`KSL_MODEL_REVISION`) and the vLLM image version.
- **Changing what Exa says:** the answer rules are in `prompts/system_prompt_scope.txt`; the fixed sentences
  (refusal, helpdesk line, email tips) in `rag/postprocess.py`. Run the benchmark after any change.
- **Logs to watch:** `logs/chatbot/chat_<date>.jsonl` (look at `flags` and the refusal rate) and
  `logs/update/last_summary.md` after each docs update.
- **Docs issues found** (worth fixing in the KSL docs): `quickstart/ibex.rst` uses `#SBATCH --memory=100G` (should
  be `--mem`).
