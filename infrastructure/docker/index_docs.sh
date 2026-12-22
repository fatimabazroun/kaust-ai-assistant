#!/bin/bash
# The indexer container: docs (mounted at /docs) -> chunks -> new Qdrant collection -> check -> alias "ksl_docs".
#   docker compose run --rm indexer [--force]          # by hand, or from the GitHub runner (infrastructure/docker/update_index.sh)
# The docs' own Sphinx extensions (their requirements file) are installed once into a kept volume, so the chunks
# are read exactly as the docs site builds them.
set -euo pipefail
cd /app
DOCS=${DOCS_IN_CONTAINER:-/docs}
SRC=${DOCS_SOURCE_SUBDIR:-docs/source}            # the Sphinx project inside the docs repository (has conf.py)
REQ=$(ls "$DOCS"/requirements*.txt "$DOCS"/docs/requirements*.txt 2>/dev/null | head -1 || true)
if [ -n "$REQ" ] && [ ! -f /cache/pydeps/.installed_$(sha1sum "$REQ" | cut -c1-12) ]; then
    echo "Installing the docs' Sphinx requirements from $REQ (once)"
    pip install --user -q -r "$REQ"
    touch /cache/pydeps/.installed_$(sha1sum "$REQ" | cut -c1-12)
fi
COMMIT=${DOCS_COMMIT:-$(git -c safe.directory="*" -C "$DOCS" rev-parse HEAD 2>/dev/null || echo "")}
python -m ksl_assistant.ingestion.update --config configs/update_pipeline.yaml \
    --docs-path "$DOCS/$SRC" --qdrant-url "${QDRANT_URL:-http://qdrant:6333}" ${COMMIT:+--commit "$COMMIT"} "$@"
