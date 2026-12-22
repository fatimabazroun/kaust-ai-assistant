#!/bin/bash
# Update the KSL Assistant's search index from the docs: called by the docs repo's GitHub workflow, or by hand.
#   infrastructure/docker/update_index.sh --docs-path /path/to/docs-repo [--commit <sha>] [--force]
# --docs-path is the docs repository (or its Sphinx folder); the Sphinx folder (with conf.py) is found inside it.
# Two ways to run, set in the runner's .env file (docs/auto_update.md):
#   KSL_UPDATE_MODE=docker  (default) the indexer container of infrastructure/docker/docker-compose.yml
#   KSL_UPDATE_MODE=venv    a Python environment on the server (VENV, default ~/venvs/ksl-assistant)
set -euo pipefail
cd "$(dirname "$0")/../.."                                  # the ksl-assistant folder
DOCS="" COMMIT="" EXTRA=()
while [ $# -gt 0 ]; do
    case "$1" in
        --docs-path) DOCS=$2; shift 2 ;;
        --commit) COMMIT=$2; shift 2 ;;
        *) EXTRA+=("$1"); shift ;;
    esac
done
[ -n "$DOCS" ] || { echo "Usage: $0 --docs-path <docs repository> [--commit <sha>] [--force]"; exit 1; }
DOCS=$(cd "$DOCS" && pwd)
mkdir -p logs/update

if [ "${KSL_UPDATE_MODE:-docker}" = "docker" ]; then
    # the docs repo root is mounted at /docs; index_docs.sh finds the Sphinx folder (DOCS_SOURCE_SUBDIR)
    DOCS_PATH="$DOCS" DOCS_COMMIT="$COMMIT" docker compose -f infrastructure/docker/docker-compose.yml run --rm \
        -e DOCS_COMMIT="$COMMIT" indexer "${EXTRA[@]}" 2>&1 | tee -a logs/update/update.log
else
    SRC="$DOCS"
    [ -f "$SRC/conf.py" ] || SRC="$DOCS/${DOCS_SOURCE_SUBDIR:-docs/source}"
    source "${VENV:-$HOME/venvs/ksl-assistant}/bin/activate"
    python -m ksl_assistant.ingestion.update --config configs/update_pipeline.yaml --docs-path "$SRC" \
        ${COMMIT:+--commit "$COMMIT"} "${EXTRA[@]}" 2>&1 | tee -a logs/update/update.log
fi
