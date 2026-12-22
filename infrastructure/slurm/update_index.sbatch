#!/bin/bash
# Index update on Ibex: start Qdrant, then docs -> chunks -> new collection -> check -> switch.
# The same update the docs repo's GitHub workflow runs on the chatbot server; here for testing and for running
# by hand. Submit from the repo root:
#   sbatch infrastructure/slurm/update_index.sbatch                       # docs at /ibex/user/$USER/ksl-docs/docs/source
#   sbatch --export=ALL,DOCS=/path/to/docs/source,FORCE=1 infrastructure/slurm/update_index.sbatch
#SBATCH --job-name=ksl-update-index
#SBATCH --time=02:00:00
#SBATCH --gpus=1
#SBATCH --constraint=a100
#SBATCH --mem=64G
#SBATCH --cpus-per-task=8
#SBATCH --output=logs/slurm/%x-%j.out
#SBATCH --error=logs/slurm/%x-%j.err

set -euo pipefail
mkdir -p logs/slurm logs/update
DOCS=${DOCS:-/ibex/user/$USER/ksl-docs/docs/source}
VENV=${VENV:-/ibex/user/$USER/venvs/ksl-assistant}
QDRANT_SIF=${QDRANT_SIF:-/ibex/user/$USER/containers/qdrant-v1.19.1.sif}
QDRANT_DATA=${QDRANT_DATA:-/ibex/user/$USER/qdrant_storage/ksl-assistant}
export HF_HOME=${HF_HOME:-/ibex/user/$USER/hf_cache}
export TIKTOKEN_CACHE_DIR=${TIKTOKEN_CACHE_DIR:-/ibex/user/$USER/tiktoken_cache}
export FASTEMBED_CACHE=${FASTEMBED_CACHE:-/ibex/user/$USER/cache/fastembed}

free_port() { python3 -c 'import socket; s=socket.socket(); s.bind(("",0)); print(s.getsockname()[1]); s.close()'; }

module load singularity
source "$VENV/bin/activate"
unset PYTHONPATH

mkdir -p "$QDRANT_DATA"
QPORT=$(free_port); GPORT=$(free_port)
singularity run --pwd /qdrant --writable-tmpfs --env QDRANT__TELEMETRY_DISABLED=true \
    --env QDRANT__SERVICE__HTTP_PORT=$QPORT --env QDRANT__SERVICE__GRPC_PORT=$GPORT \
    -B "$QDRANT_DATA:/qdrant/storage" "$QDRANT_SIF" > "logs/slurm/qdrant-$SLURM_JOB_ID.log" 2>&1 &
QPID=$!
trap 'kill $QPID 2>/dev/null || true' EXIT
for i in $(seq 1 60); do curl -fs "http://127.0.0.1:$QPORT/healthz" >/dev/null && break; sleep 2; done

echo "Update: docs $DOCS, Qdrant $QDRANT_DATA (port $QPORT) | $(date) | $(hostname)"
COMMIT=$(git -C "$DOCS" rev-parse HEAD 2>/dev/null || echo "")
python -m ksl_assistant.ingestion.update --config configs/update_pipeline.yaml --docs-path "$DOCS" \
    --qdrant-url "http://127.0.0.1:$QPORT" ${COMMIT:+--commit "$COMMIT"} ${FORCE:+--force}
echo; cat logs/update/last_summary.md
echo "Finished: $(date)"
