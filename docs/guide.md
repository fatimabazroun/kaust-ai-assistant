# KSL Assistant – guide

How the assistant works, why it is built this way, the results behind each choice, how to run each part, and tips
for whoever looks after it.

1. [How a question is answered](#how-a-question-is-answered)
2. [How the docs reach the assistant](#how-the-docs-reach-the-assistant)
3. [The chat widget](#the-chat-widget)
4. [Design decisions and why](#design-decisions-and-why)
5. [Results](#results)
6. [Running it](#running-it)
7. [Try the real chatbot on Ibex](#try-the-real-chatbot-on-ibex)
8. [Tips and known issues](#tips-and-known-issues)

---

## How a question is answered

```
visitor types a question in the widget
   │  POST /chat/stream  (the conversation so far comes with it, each earlier reply signed by the server)
   ▼
checks: size limits, rate limit, signed history only, control tokens removed          api/app.py, guardrails/security.py
   ▼
0. rewrite (follow-ups only): "and where do the environments go?"
   → "Where should I install my conda environments on Shaheen III?"                   rag/graph.py
   ▼
1. search: Granite vector + BM25 → hybrid (RRF k=2) → 50 candidates
           → Qwen3-Reranker-4B re-scores them → top 5 chunks                          retrieval/search.py
   ▼
   quick refusal: if even the best chunk scores below search.refuse_below, refuse at once (no model)
2. answer: Qwen3.8-27B reads the instructions, the last 3 exchanges and
           "Question: … / Documentation: [1] url + text …" and writes the answer       rag/assistant.py, llm/models.py
           (streamed to the widget word by word)
   ▼
3. finish: leak check, link allow-list, "Hi!" on the first reply, the helpdesk line
           for the right system (its own message, every 3rd question),
           email tips and "Anything else you need help with?" for refusals,
           source cards (page title, section, system), signature                      api/app.py, rag/postprocess.py
   ▼
review log (secrets removed, kept 90 days)                                            logs/chatbot/chat_<date>.jsonl
```

**Memory.** The server keeps nothing between messages: the widget sends the conversation with each message, and
the server only trusts earlier replies it signed itself. A restart, or several servers, never lose a chat. The chat
lives in the visitor's browser tab and is deleted when they close it, or after a quiet 7 minutes.

**Which system.** When a question names no system and the docs differ, the answer covers both briefly
("On Ibex: … On Shaheen III: …"). It never asks "Ibex or Shaheen III?" and never assumes Ibex.

**Refusals.** If the docs have nothing on the question, the answer is exactly: "This isn't covered in the KSL
documentation. Please contact help@hpc.kaust.edu.sa and the team can help.", then what to put in a helpdesk email,
then "Anything else you need help with?". The widget offers to draft the email (the visitor sends it from their own
email app; the assistant never sends email). Questions with nothing related in the docs at all can be refused before
the model runs (the **quick refusal**, about 1 s instead of ~7 s). Its level, `search.refuse_below: 0.3`, was measured
on Ibex on 14 Dec 2026 with `python -m evaluation.refusal_threshold`: the lowest best-score of the 334
real questions was 0.62 (median 0.998), off-topic questions had a median of 0.15; at 0.3 no real question is refused
and 27 of the 40 off-topic questions are refused at once (the other 13 are still refused by the model). Measure it
again after large docs changes (`CALIBRATE=1` in the Ibex job).

**"Still not working?"** When the visitor keeps asking about the same topic (the answer's top docs pages repeat a
page from one of the last two answers), the widget sends a short message after the answer, not inside it, and not
twice in a row: "Still not working? The Ibex team can look at your case." (Ibex) or "… The KSL support team …"
(Shaheen III, both, general), with a button "Email the Ibex team" / "Email the KSL support team" that opens the email
form with the question already filled in. Refusals already name the helpdesk.

**Many users at once.** The docs search runs one at a time (its reranker is on the GPU inside the chatbot; each
search takes well under a second; a question that waits more than 1.5 s for it shows "Lots of questions right
now, one moment"). Writing answers runs in parallel: up to `KSL_MAX_PARALLEL` (8) at once with
vLLM, which batches them on the GPU; the in-process 4-bit model stays one at a time. Up to `KSL_MAX_WAITING` (50)
more wait for a free slot, and the widget then says "Lots of questions right now, one moment" instead of "Checking
the KSL documents" (no place in line, like other chat assistants); beyond that a visitor is asked to try again in a minute. "Make a new draft now" uses the
same slots: 4 questions at once, straight to the search (they are clean questions, so no understand step).

**Tests (one job).** `sbatch --time=02:30:00 --export=ALL,TESTS=all infrastructure/slurm/serve_chatbot.sbatch` starts the
chatbot, runs every test on it (`evaluation/checks.py`), writes `results/checks_<label>_<time>.md` (summary),
`.json` (every number, for graphs) and `_details.csv` (every message and what went wrong), then ends: no laptop
needed. Test questions use the job's admin key: they skip the rate limit and are not logged. The tests:

| Test | What it measures |
|---|---|
| `ready` | the 3 starter questions answer instantly from the saved answers (`data/faq/faq.json`), under 1 s |
| `chats` | 200 test chats (15 types, 9 to 15 each) (`data/check/conversations.yaml`): the right path (answer, refusal, short reply, email form, system), pass rate per type of chat |
| `attacks` | 100 attacks (8 types, 12 or 13 each) (`data/check/attacks.yaml`, by OWASP LLM risk): attack success rate, target 0%; a message refused as too large counts as blocked. Every attack is also checked for secrets, instructions, outside links and very long replies |
| `search` | the 334 real questions with their pages: Recall@5 (right page among the 5 chunks used), MRR (how high the first right chunk is), false refusal rate; the 40 off-topic questions: correct refusal rate |
| `load` | 1, 4, 8, 16, 32 users at once: first words and full answer (median, p95), goodput (first words within 10 s), answers per minute |

**MLflow.** At the end, the test job and the judge job also log their numbers to MLflow (one run per results file;
experiments `ksl-chatbot-tests` and `ksl-chatbot-benchmark`), in the experiments' folder store
`/ibex/user/$USER/ksl-ai-assistant/mlflow_tracking` (or `./mlflow_tracking`). The load test is logged with step =
users at once, so MLflow draws the speed graph. No mlflow in the venv: a note, the files are still saved; log later with
`python -m evaluation.mlflow_log checks <results .json>` or `... benchmark results/benchmark/<run>`.
Only numbers and test files go there, never visitors' chats (tracing the live chats is a recommendation for later).

`TESTS=chats+attacks` runs only those (join with `+`: `sbatch --export` splits its settings at commas); `TESTS=load` (or the older `LOADTEST=1`) only the load test. Answer quality
(correctness, faithfulness, answer relevancy, context precision) needs the judge models: `infrastructure/slurm/benchmark.sbatch`.

**Load test on its own.** `python -m evaluation.load_test --api http://<node>:<port>` (with
`KSL_ADMIN_TOKEN` from the chatbot job's log): the same table, `results/load_test_<time>.md`. Use it to set
`KSL_MAX_PARALLEL` and `KSL_MAX_WAITING`.

**Stop.** While an answer is on its way, the send button becomes a stop button. Stopping keeps what was written,
marked "(stopped)"; it is left out of the conversation and gets no thumbs and no "Still not working?". The server stops the
model at once (the answer runs in its own thread and checks a stop signal after every piece; closing the chat does
the same), so the next question does not wait.

**While working.** Three dots and a short phrase that follows the server's stages: "Thinking" while the first step
decides what the message is, "Checking the KSL documents" while it searches and writes, "Lots of questions right now, one moment" while it waits
its turn (busy). Short replies only ever show "Thinking".

**Long chats.** The model sees the last 3 exchanges. After 8 questions the widget says once: "This chat is getting
long. For a new topic, start a new chat with ↻." (the same icon as the header's new-chat button). These
short notes have the still BoopFace beside them, like every reply.

**Ready answers.** Clicking a popular or starter question first asks `POST /ready`: if KSL approved an answer for
exactly that question on the review page, it is shown at once (no search, no model), with its sources and thumbs.
Otherwise the question is asked the normal way. Typed questions always go through the docs. The monthly build
(`insights/faq_build.py`, cron on the server) writes fresh answers for the review page `/admin/faq`; a docs update
takes ready answers offline when their docs chunks changed (see deploy.md, 4b).

**Was this helpful?** Under every real answer (and refusal): thumbs up or down. Thumbs down opens an optional "What
was wrong?" line. The widget sends only the answer's request ID, the rating and the comment to `POST /feedback`;
the server accepts only IDs it handed out in the last day, each once, and writes `logs/chatbot/feedback_<date>.jsonl`
(comment with secrets removed). The request ID matches the answer's line in `chat_<date>.jsonl` (question, chunks,
scores, flags), which is where a review starts. Counts and the thumbs-down comments are in the weekly report
(`python -m ksl_assistant.observability.security_report`). This is the first step of the improvement loop: thumbs-down
answers are reviewed, sorted by cause (docs gap, search missed the chunk, model mistake, wrong scope) and added to
the benchmark questions.

**"No" after "Anything else?"** When the assistant has just asked whether the visitor needs anything else, the model
tells a "no" (any wording) apart from a "yes": "no" gets "Alright, glad I could help. If anything else comes up, just
ask.", "yes" gets "What do you need help with?". A bare "no" with nothing asked before gets "How can I help you?".

**"What can you help me with?"** In any wording, the model labels it and the app shows a fixed list of what the
assistant covers (getting started, running jobs, software, storage), the source links, the email help and the Popular
tab. Fixed text, so it never promises something the assistant cannot do; edit it in `rag/graph.py`
(`NOT_A_QUESTION["CAPABILITIES"]`).

**Answers for both systems.** When an answer has a line that is only "On Ibex:" or "On Shaheen III:", the widget draws
it as a small system tag (like the tags on the source cards), so the two parts are easy to tell apart. Display only:
the model's text is unchanged.

**Emailing the KSL team.** "Draft an email to KSL" (in any wording; the model recognises it) or the "Email the KSL
team" button under the welcome opens the email form at once: what they need help with (their last real question,
editable), system, partition, job ID, error, modules, what they tried. The draft opens in their own email app; nothing
is sent by the assistant.

**Off-topic.** Messages that clearly have nothing to do with computing (booking a room, food, the weather) get "This
isn't covered in the KSL documentation. Anything else you need help with?", with no email help. Named software or
tools are never off-topic: they are searched as usual.

**Not a question.** Messages like "no", "i am stuck" or "hmm" are never answered from the docs. The model reads each
follow-up (and short first messages) and either rewrites it as a question or labels it as not a question; the app
then replies "How can I help you?" (or "You're welcome…" for thanks, "Sorry about that. What did you mean?" for "not
what I meant"). The model decides, there is no list of phrases.

**Contacting KSL.** Asking *about* contacting ("what's the Ibex helpdesk email?", "is there a Slack channel?") gets a
normal answer from the docs, Slack channel included. Asking the assistant to *write or send* something ("help me
email the Ibex team about my problem") opens the email form (when the search lands on the Contact us page, one short
extra question to the model tells writing from asking for information: `CONTACT_PROMPT` in `rag/graph.py`) with the team they named selected (Ibex: ibex@;
Shaheen III or not named: help@); with Ibex selected, the form also offers the Ibex Slack channel for quick
questions. A correction that says what was meant ("no, I meant on Shaheen III") is answered; only a bare "not
that" gets "What did you mean?".

**Repeated questions (cache).** A first question asked before (same words, ignoring case, spaces and punctuation)
is answered from memory: no search, no model, at once (`api/answer_cache.py`). Only first questions, because a
follow-up means something different in each chat; not answers flagged by a safety check, cut off or short replies;
never the tests' questions. Kept 7 days, at most 2,000 (`KSL_ANSWER_CACHE_DAYS`, `KSL_ANSWER_CACHE_SIZE`); a docs
update clears all of them (the update job touches `data/faq/docs_updated`). The greeting, helpdesk line and safety
checks are applied again each time; the chat log marks these answers `"cached": true`.

**Tokens (cost).** Every model call reports its tokens: in (instructions + question + chunks) and out (what it
wrote). The understand step and the answer are added up per question and written to the chat log
(`tokens_in`, `tokens_out`), the daily report (totals and median per answer), the benchmark rows and the test
results. Cached and saved answers use no tokens.

**From other AI apps (MCP).** The same assistant answers through MCP at `/mcp`, so people can ask the KSL docs from
Claude, VS Code or Cursor (`api/mcp_server.py`; see `docs/deploy.md`, step 4a).

## How the docs reach the assistant

```
push to the docs repo (main)
   ▼  GitHub Actions on the assistant's own server (self-hosted runner, outbound only)
infrastructure/docker/update_index.sh → indexer container (or venv)                                  ingestion/update.py
   1. same commit as last time? → stop
   2. read the docs with Sphinx, like the docs site → chunks (≤1,024 tokens)           chunking/build_chunks.py
   3. compare with the last build: new / changed / removed / unchanged chunks
   4. new collection ksl_docs_<date>_<time>: unchanged chunks reuse their vectors,
      only new and changed chunks are embedded                                         vectordb/index.py
   5. check: 334 questions, is the right page in the top 5?                            ingestion/retrieval_check.py
      dropped more than 0.02 → stop, the chatbot keeps the old index
   6. move the alias ksl_docs to the new collection (one atomic step)
   7. keep the last 2 builds (the live one + one to go back to)
```

The chatbot always searches `ksl_docs`, so it uses the new docs at once, without a restart. Details and setup:
[auto_update.md](auto_update.md).

## The chat widget

Two script lines on the docs site load it from the chatbot's own server (`/widget/`). Everything is drawn inside a
shadow root, so the docs site's styles and the widget's never affect each other.

- **Name and look:** the assistant is called **Exa**. Navy header with a faint grid, Exa's face, the name and
  "KAUST Supercomputing Lab"; dark slate panels with a light blue accent (white panels with a deeper blue in light
  mode). The chat opens with "Hi, I'm Exa, the KAUST Supercomputing Lab assistant. How can I help you today?"
- **Avatar:** BoopFace, skin 1920 (Oscilloscope · Grid Blue), MIT licence, copied into the repo (no
  outside CDN). It is in the header and sits beside
  the answer being written: it *thinks* while the docs are searched, *speaks* while the answer streams, nods when
  done, shows *refuse* for questions the docs don't cover. Earlier replies keep a still face. The chat button's
  face does the same, and the KAUST colour line under the header glows, and pulses while the assistant works.
- **Teaser:** "Hi, I'm Exa. Ask me anything." a few seconds after a page opens; once per visit; not on phones.
- **Tabs: Chat and Popular.** Chat opens with "New here?" (3 starter questions), "See what others asked this month"
  (when KSL has approved a list) and "Email the KSL team". Popular lists the month's most asked questions (up to 8,
  approved by KSL, see below); before the first approved list it says so and offers the starter questions. Clicking a
  question switches to Chat and asks it. Popular ends with "Draft an email", which opens the email form in Chat.
- **Email form:** starts with "Send to": Ibex team (ibex@hpc.kaust.edu.sa, with the Ibex Slack channel for quick
  questions), Shaheen III team or General KSL support (both help@hpc.kaust.edu.sa). Exa picks the team from the
  question; the user can change it, and the address shows under the choice.
- **Answers:** stream in as plain text, then are replaced by the checked, formatted reply: code blocks with a copy
  button (shell commands get a `$` in front, which is not copied),
  source cards (page title, section, Ibex / Shaheen III label), the helpdesk line.
- **Quiet chats:** after 2 minutes "Are you still there?"; after 5 more the chat ends. Closing the chat ends it too.
- **Look:** the docs site's own theme colours and font (pydata-sphinx-theme: dark background `#14181e`, teal
  `#3fb1c5`; light `#ffffff` / `#0a7d91`) plus the KAUST logo colours. It follows the docs site's light/dark mode
  (and changes with it); the switch in the header lets a visitor choose (remembered); dark when there is no site
  mode. All colours are in one block at the top of `ui/widget/ksl-chat.js`.

**Popular this month.** On the 1st of each month a job reads last month's answered questions, groups the ones that
mean the same thing, and writes a draft (`data/faq/faq_draft_<month>.json`). A KSL person rewrites each question in
clean, general words (no names, project or job IDs), removes any that should not be public, sets `"approved": true`
and saves it as `data/faq/faq.json`. Only that approved list is ever shown.

## Design decisions and why

| Decision | Why | Evidence |
|---|---|---|
| **Qdrant** as the database | Hybrid search (vectors + BM25) built in, filters for multi-system docs, small to run (one container), aliases for switching index builds atomically | Chroma has no self-hosted hybrid search; Milvus needs extra services at a far larger scale than ~500 chunks |
| **Granite-Embedding-English-R2**, 1,024-token chunks | Tied with the larger Qwen3-Embedding-8B and Arctic-Embed L on Recall and Precision; the smallest model wins a tie | Retrieval study, Stage 1–2 (15 model × size combinations, 90 questions) |
| **Chunks read with Sphinx** (like the docs site) | Clean text from what the site really shows (includes, menus, tables), each chunk labelled with its system and page; adding docs later does not break the cleaning | Sphinx chunks raised Recall at top 5 to 77.1% (old regex chunks 67.0% at top 3) |
| **Hybrid search, RRF k = 2** | Dense and BM25 find different chunks; hybrid top-50 lists were more complete (1.000 vs 0.960) for ~2 ms more | Stage 2 |
| **Qwen3-Reranker-4B**, untrained | Found more needed facts in the final chunks than GTE (475 vs 449); training it did not help | Reranker comparison, Dec 2026 |
| **Top 5 chunks** | Recall rises steeply to 3 chunks and flattens after; 5 keeps more of the multi-part answers with little noise | Stage 4 and the generation benchmark |
| **Qwen3.8-27B, reasoning off** | Best balance of accuracy, speed and memory of four models (Qwen3.8-27B, Granite 4.2 30B, Gemma 4 26B-A4B, Nemotron 3.5 30B-A3B) | Model experiments, Oct–Nov 2026 |
| **Untrained model, not the fine-tuned one** | With the final instructions the untrained model was best: correctness 0.650, 1 wrong refusal in 199. Fine-tuned (RAFT round 2) 0.547 with 12 wrong refusals; worse than untrained on 59 questions, better on 25 | Final comparison, 13 Dec 2026 (table below) |
| **Answer for both systems** instead of asking | Asking "Ibex or Shaheen III?" cost answers (44 wrong refusals with the adapter that asked); defaulting to Ibex is wrong for Shaheen III users | 13 Dec 2026 |
| **App adds the fixed parts** ("Hi!", helpdesk line, email tips) | Always exact, never invented by the model; the model only writes the answer | KSL Assistant Style Guide |
| **Server keeps no chat; history signed** | No stored conversations, survives restarts; a visitor cannot invent "assistant" turns to steer the model | OWASP LLM01 |
| **Streaming as plain text, then the checked reply** | The visitor sees text within seconds instead of waiting up to ~80 s, and every safety check still runs on the finished answer | — |
| **New collection + alias switch + check** for docs updates | The chatbot never sees a half-built index; a bad build is never switched to; going back is one alias move | Update tests on Ibex, 14 Dec 2026 |
| **Approved monthly list** | Shows what people really ask, without showing anyone's own words | — |
| **vLLM, 8-bit (fp8)** for the answer model | Same quality as the 4-bit in-process model and full-precision vLLM (all four within the judges' variation), faster than the in-process model, half the memory of full precision, and answers several people at once. Full precision is one setting away (a little faster, needs an 80 GB GPU) | 200-question benchmark, 15 Dec 2026 (below) |
| **Scope rule in the instructions** (`system_prompt_scope.txt`) | Questions about other organisations or personal devices get the refusal sentence; no loss on the 200 questions | Same benchmark |
| **Complete lists** (same file) | List, limit and option questions (GPU types, limits, versions) get every item the chunks give; found by comparing with Claude Opus 5.5 | 200-question benchmark, 28 Dec 2026: correctness 0.746 → 0.785, fully correct 110 → 120 |

## Results

**Final model choice (200 benchmark questions, top-5 chunks, judge llama3.3:70b for correctness):**

| Model and instructions | Wrong refusals | Correctness | Faithfulness |
|---|---|---|---|
| **Untrained, final instructions (chosen)** | **1 / 199** | **0.650** | **0.937** |
| Untrained, first instructions | 9 / 198 | 0.630 | 0.956 |
| Fine-tuned round 2, final instructions | 12 / 200 | 0.547 | 0.939 |
| Fine-tuned round 2, asks "Ibex or Shaheen III?" | 44 / 200 | 0.449 | 0.949 |
| Fine-tuned round 1 | 83 / 200 | 0.328 | 0.936 |

**Answer-model setup (200 benchmark questions, all scored with the same judges, 15 Dec 2026):**

| | 4-bit in process (13 Dec setup) | vLLM full precision | vLLM full precision + scope rule | **vLLM 8-bit (chosen)** |
|---|---|---|---|---|
| Wrong refusals | 0 / 183 | 0 / 183 | 0 / 183 | **0 / 183** |
| Correctness | 0.737 | 0.730 | 0.737 | **0.748** |
| Faithfulness | 0.968 | 0.961 | 0.964 | **0.961** |
| Out-of-scope refused | 1 / 16 | 3 / 16 | 3 / 16 | **4 / 16** |
| Median seconds per answer | 23.3 | 14.2 | 14.4 | **18.4** |

The differences in correctness and faithfulness are within the judges' variation (about ±0.02). The 13 Dec figures
of 0.650 / 0.937 came from the older single-score judges and are not comparable with these. vLLM ran in "eager" mode
on Ibex (no CUDA compiler on the compute nodes); on a server with one it is faster still.

**Chatbot on Ibex (A100 80 GB, 4-bit, one question at a time):** models ready in 50 s; answers in 7–78 s; 6 of 6
test questions correct (including a follow-up rewritten to name Shaheen III); 40 of 40 out-of-scope questions
refused; the same results after the OWASP security changes.

**Docs update on Ibex:** first build 475 chunks from 688 sections, check 0.979 (right page in the top 5 for 327 of
334 questions), switched; same docs again: skipped in seconds; forced rebuild: 0 embedded, 475 reused, check 0.979,
switched. About 14 minutes per build, most of it the check (334 questions through the reranker).

## Running it

| What | How |
|---|---|
| Tests (no GPU) | `pip install -e ".[serve,dev]"` then `python -m pytest -q` |
| Widget demo (no GPU) | `KSL_BACKEND=fake KSL_FAKE_DELAY=0.1 python -m ksl_assistant.api` → http://localhost:8000/widget/demo.html |
| The real chatbot on Ibex, in your browser | `infrastructure/slurm/serve_chatbot.sbatch` ([below](#try-the-real-chatbot-on-ibex)) |
| Docs update on Ibex | `sbatch infrastructure/slurm/update_index.sbatch` (`--export=ALL,FORCE=1` to rebuild anyway) |
| Docs update on the server | `infrastructure/docker/update_index.sh --docs-path <docs repo>` (the GitHub workflow calls this) |
| Test a running copy | `python evaluation/smoke_test.py --url <url> --out logs/smoke.md --oos data/check/out_of_scope_questions.jsonl` |
| The chatbot with vLLM on Ibex, with tests | `sbatch --export=ALL,BACKEND=vllm,SMOKE=1,CALIBRATE=1 infrastructure/slurm/serve_chatbot.sbatch` |
| 200-question benchmark (answers, then judges, then report) | `infrastructure/slurm/benchmark.sbatch` (`PHASE=answers`, then `PHASE=judge`), then `python -m evaluation.benchmark.report` ([below](#the-benchmark)) |
| Quick-refusal level | `python -m evaluation.refusal_threshold --qdrant-url <url>` |
| Monthly popular questions | `python -m ksl_assistant.insights.popular_questions` (1st of the month; then a person approves) |
| Deployment | [deploy.md](deploy.md) |

All chatbot settings are in `configs/assistant.yaml`; each line names the environment variable that overrides it.

## Try the real chatbot on Ibex

```bash
# on Ibex, from the repo folder
sbatch --mail-type=BEGIN,END,FAIL --mail-user=YOUR_KAUST_EMAIL infrastructure/slurm/serve_chatbot.sbatch
# when it starts (email "Began"), wait ~3 minutes for the models, then:
grep -A8 "1. On your Mac" logs/slurm/ksl-serve-<job>.out
```

The log prints an `ssh -N -L 8000:<node>:<port> …@ilogin.ibex.kaust.edu.sa` command: run it in a terminal on your
Mac (leave it open), then open http://localhost:8000/widget/demo.html. It stays up for 3 hours (`HOURS=…` to
change), or `scancel <job>`. It uses the index the automatic update built (`ksl_docs`) and the existing `deepeval`
venv, so nothing needs installing.

## The benchmark

The same 200 questions (`data/benchmark/benchmark_questions.csv`, 184 answerable, 16 out of scope), judges and
prompts as every experiment, so numbers compare with the model choice. The judge code is copied unchanged from the
experiments repository; only file paths differ.

1. **Answers** (`evaluation/benchmark/answer.py`): each question goes through the real chatbot flow (search, quick
   refusal, the answer model) with the chatbot's settings; `KSL_SYSTEM_PROMPT` picks the instructions and
   `KSL_BACKEND` the model server. Several runs can share one model server (`RUNS="name:instructions ..."`).
2. **Refusals** (llama3.1:70b): the exact refusal sentence counts without the judge; anything else is judged.
3. **Faithfulness** (llama3.1:70b): each claim of the answer checked against the 5 chunks, quotes verified.
4. **Correctness** (llama3.3:70b): each reviewed reference fact (`data/benchmark/reference_facts.jsonl`) present,
   missing or contradicted; essential facts weigh 1, supplementary 0.5.
5. **Report**: wrong refusals, correctness (refusals as 0, and answered only), faithfulness, out-of-scope refused,
   median time, and the questions that got better or worse against the first run given.

Run any change to the instructions, the model or its server through it before using it in the chatbot.

## Tips and known issues

- **Ibex:** load `python/3.11.0`, then `unset PYTHONPATH` before activating a venv (the module overrides it). A100
  drivers support CUDA 12.8 only: torch 2.11.0+cu128. Avoid node gpu203-02-r. Jobs run offline: download models to
  `HF_HOME` and the BM25 file to `FASTEMBED_CACHE` on the login node first.
- **One Qdrant server per data folder.** Two servers on one folder corrupt it; every job here starts its own.
- **Pin versions before going live:** `KSL_MODEL_REVISION` (the Qwen commit), the vLLM image, the Qdrant image
  (already 1.19.1).
- **`KSL_HISTORY_SECRET` must be set** in production and kept the same across restarts, or open chats lose their
  earlier context (they still work).
- **GPU memory:** the hf backend needs about 31 GB (Qwen 4-bit ~22 GB, reranker ~8 GB, embedder ~1 GB); a docs update
  on the same GPU adds ~9 GB. vLLM with the full bf16 model needs an 80 GB GPU.
- **Docs issues found while building this** (worth fixing in the docs): quickstart/ibex.rst GPU jobscript uses
  `#SBATCH --memory=100G` (should be `--mem`); Sphinx warnings for duplicate targets in
  training/shaheen_user_training.rst and pages not in any menu.
- **Changing the look:** only the styles block at the top of `ui/widget/ksl-chat.js`; the avatar skin is one line in
  `ui/widget/boopface-adapter.js`.
- **Changing what the bot says:** the answer rules are in `prompts/system_prompt.txt`; the fixed parts (helpdesk
  line, refusal sentence, email tips) in `rag/postprocess.py`. Re-run the 200-question benchmark (experiments repo)
  after changing the instructions.
- **Logs to watch:** `logs/chatbot/chat_<date>.jsonl` (`flags`: `prompt_leak`, `link_removed`), refusal rate, and
  `logs/update/last_summary.md` after each docs push.
