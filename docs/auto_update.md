# Automatic updates when the docs change

Every push to the KSL docs repository's `main` branch updates what the assistant searches, so it answers from the
new documentation within minutes. Nobody runs anything by hand.

```
push to docs repo -> GitHub Actions workflow -> self-hosted runner on the chatbot server
   -> infrastructure/docker/update_index.sh -> chunks -> compare -> new Qdrant collection -> check -> switch
```

## What happens in one update (`src/ksl_assistant/ingestion/update.py`)

1. **Skip if already done.** The same docs commit is never indexed twice.
2. **Chunks.** The docs are split into chunks exactly as in the experiments (Sphinx chunks with section labels).
3. **Compare.** New, changed and removed chunks are counted. If the docs changed but no chunk did, the live index
   stays and only the commit is recorded.
3b. **Security scan** of new and changed chunks. Real keys and tokens are replaced with `[REDACTED]` and listed (also
   remove them from the docs). Text that reads like instructions to the model ("ignore previous instructions",
   chat control tokens) stops the update before anything is indexed; a person reads the listed chunks and, if they
   are fine, runs the update again with `--accept-flagged`. (None of the current 156 docs files trips either check.)
4. **New collection.** A new Qdrant collection is built (`ksl_docs_<date>_<time>`). Unchanged chunks copy their
   vectors from the live collection, so only new and changed ones are embedded.
5. **Check.** The retrieval check questions are searched in the new collection. If it finds clearly fewer facts than
   the live one (more than 2 points lower, `check.max_drop`), it is deleted and **not** switched on; the GitHub run
   turns red and shows why.
6. **Switch.** The chatbot searches the name `ksl_docs` (an alias). The alias moves to the new collection in one
   step, so users never see a half-built index. The last 2 builds are kept, so the previous one can be switched back.

The result of every run is in `logs/update/last_summary.md` and on the GitHub run page.

## One-time setup (KSL, on the chatbot server)

### 1. The runner

The runner is a small GitHub program on the chatbot server that waits for jobs. It only connects **out** to GitHub
(HTTPS), so no firewall opening is needed.

1. In the docs repository on GitHub: **Settings → Actions → Runners → New self-hosted runner → Linux**.
2. On the server, as the user that runs the chatbot, follow the commands GitHub shows (download, `./config.sh`).
   When asked for labels, add: `ksl-assistant`.
3. Install it as a service so it starts with the server: `sudo ./svc.sh install && sudo ./svc.sh start`.
4. In the runner folder, create the file `.env` pointing at the ksl-assistant folder:
   ```
   KSL_ASSISTANT_HOME=/path/to/ksl-assistant
   KSL_UPDATE_MODE=docker        # the indexer container of infrastructure/docker/docker-compose.yml (the default);
                                 # or venv, with VENV=/path/to/venv, for an install without Docker
   ```
   and restart the service (`sudo ./svc.sh stop && sudo ./svc.sh start`). With Docker, the runner's user must be
   allowed to run `docker compose` (member of the `docker` group), and `infrastructure/docker/.env` must exist (see deploy.md).

The runner is registered to the docs repository only. The docs repository is private, so only KSL's own pushes can
start jobs on the server.

### 2. The workflow

Copy `infrastructure/github/update-assistant.yml` from this repository into the docs repository as
`.github/workflows/update-assistant.yml`, and push it. If the live site is built from a branch other than `main`,
change `branches: [main]` in that file.

### 3. Test it

In the docs repository: **Actions → Update KSL Assistant index → Run workflow**. The run page shows the summary,
for example:

```
Chunks: 476 (1 new, 2 changed, 0 removed, 473 unchanged)
Embedded 3 chunks, reused 473 from the live index
Retrieval check, new index: 0.979 (live: 0.979)
Switched: `ksl_docs` now points to `ksl_docs_20270110_091502`.
```

The update was tested on Ibex on 14 Dec 2026: first build 475 chunks, check 0.979, switched; same docs again:
skipped in seconds; forced rebuild: 0 embedded, 475 reused, check 0.979, switched.

## Setting up and testing on Ibex

One environment for the update (Sphinx for the docs, the search models, Qdrant client):

```bash
module load python/3.12.1 && unset PYTHONPATH
python -m venv /ibex/user/$USER/venvs/ksl-assistant
source /ibex/user/$USER/venvs/ksl-assistant/bin/activate
pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu128
pip install -e ".[update]"
pip install -r /ibex/user/$USER/ksl-docs/docs/requirements.txt     # the docs' own Sphinx extensions
```

The first run builds the whole index (every chunk is embedded); later runs only embed what changed:

```bash
sbatch infrastructure/slurm/update_index.sbatch
cat logs/update/last_summary.md
```

## Running an update by hand

```bash
infrastructure/docker/update_index.sh --docs-path /path/to/docs-repo            # only if something changed
infrastructure/docker/update_index.sh --docs-path /path/to/docs-repo --force    # rebuild anyway
# with Docker directly:  cd infrastructure/docker && docker compose run --rm indexer [--force]
```

## Switching back to the previous build

`logs/update/state.json` lists the live collection and the previous one. To go back:

```python
# inside the indexer container: cd infrastructure/docker && docker compose run --rm --entrypoint python indexer
from ksl_assistant.ingestion.steps import Steps
from ksl_assistant.utils.config import load_config
Steps(load_config("configs/update_pipeline.yaml")).switch_alias("ksl_docs", "<previous collection>")
```
