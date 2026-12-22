#!/bin/bash
# The full chatbot on an Ibex GPU (Qdrant + search + Qwen3.8-27B), kept running so you can open it in your browser
# from your laptop through an SSH tunnel. For trying it out and showing it; not the deployment (docs/deploy.md).
# Submit from the repo root:
#   sbatch --mail-type=BEGIN,END,FAIL --mail-user=YOUR_KAUST_EMAIL infrastructure/slurm/serve_chatbot.sbatch
#   Options (--export=ALL,...): HOURS=2 (how long it stays up), QDRANT_DATA, KSL_COLLECTION, VENV,
#     BACKEND=vllm   (default) answer with vLLM, 8-bit (fp8), from the vllm-cu12 venv. BACKEND=hf = 4-bit model in process
#     SMOKE=1        run the test questions (6 + streaming + 40 out-of-scope) once it is up: logs/smoke-<job>.md
#     CALIBRATE=1    first measure the quick-refusal level (334 real + 40 off-topic questions, search only, ~10 min)
#     TESTS=all      run the tests on itself once it is up, save results/checks_<label>_<time>.md/.json, then end
#                    (no laptop needed). Or a list joined with +: TESTS=chats+attacks (not commas: sbatch
#                    --export splits at commas). Tests: ready, chats, attacks, search, load (evaluation/checks.py).
#                    TESTS_LABEL=name for the results file (default: 1gpu / 2gpu, -cudagraphs),
#                    LOADTEST_USERS=1+4+8+16+32 (default). LOADTEST=1 is the same as TESTS=load
#     SEARCH_GPU=1   two GPUs: vLLM alone on the first, the search (embedder + reranker) on the second.
#                    Submit with --gpus=2 (and VLLM_GPU_UTIL defaults to 0.90, as vLLM has its GPU to itself)
#     VLLM_EAGER=0   CUDA graphs instead of eager mode (faster writing); VLLM_EXTRA="..." adds vLLM flags
#                    (default with VLLM_EAGER=0: -O0, i.e. no torch.compile, which needs nvcc that Ibex lacks)
#   All tests, unattended:  sbatch --time=02:30:00 --export=ALL,TESTS=all infrastructure/slurm/serve_chatbot.sbatch
#   Load test only:         sbatch --time=01:30:00 --export=ALL,TESTS=load infrastructure/slurm/serve_chatbot.sbatch
#   With the test questions:  sbatch --export=ALL,SMOKE=1 --mail-type=... infrastructure/slurm/serve_chatbot.sbatch
#   vLLM needs its container once (login node, ~10 GB):
#     export SINGULARITY_TMPDIR=/ibex/user/$USER/tmp SINGULARITY_CACHEDIR=/ibex/user/$USER/singularity_cache
#     singularity pull /ibex/user/$USER/containers/vllm-openai.sif docker://vllm/vllm-openai:latest
#   (note the version it pulled: singularity exec /ibex/user/$USER/containers/vllm-openai.sif vllm --version)
#   Or a vLLM venv instead of the container: VLLM_VENV=/ibex/user/$USER/venvs/vllm-cu12 (made with python/3.12.1).
#   The A100 driver supports CUDA 12.8: newer vLLM images (CUDA 13) stop with "NVIDIA driver ... too old".
# When the job is running, the log (logs/slurm/ksl-serve-<job>.out) prints the exact ssh command and link.
#
# Default search index: the one the automatic update built and checked (alias ksl_docs). Uses the existing deepeval
# venv (it has torch, transformers, the search libraries, fastapi, uvicorn and langgraph) with this repo's src/.
#SBATCH --job-name=ksl-serve
#SBATCH --time=04:00:00
#SBATCH --gpus=1
#SBATCH --constraint=a100
#SBATCH --exclude=gpu203-02-r
#SBATCH --mem=110G
#SBATCH --cpus-per-task=8
#SBATCH --output=logs/slurm/%x-%j.out
#SBATCH --error=logs/slurm/%x-%j.err

set -euo pipefail
mkdir -p logs/slurm logs/chatbot
HOURS=${HOURS:-3}
VENV=${VENV:-/ibex/user/$USER/venvs/deepeval}
QDRANT_SIF=${QDRANT_SIF:-/ibex/user/$USER/containers/qdrant-v1.19.1.sif}
QDRANT_DATA=${QDRANT_DATA:-/ibex/user/$USER/qdrant_storage/index_update/ksl_docs}
export KSL_COLLECTION=${KSL_COLLECTION:-ksl_docs}
export HF_HOME=${HF_HOME:-/ibex/user/$USER/hf_cache}
export FASTEMBED_CACHE=${FASTEMBED_CACHE:-/ibex/user/$USER/cache/fastembed}
export KSL_LOG_DIR=logs/chatbot
export KSL_HISTORY_SECRET=${KSL_HISTORY_SECRET:-$(python3 -c 'import secrets; print(secrets.token_hex(32))')}
export KSL_RATE_LIMIT_PER_MIN=${KSL_RATE_LIMIT_PER_MIN:-200}     # a test copy: the smoke test asks quickly
BACKEND=${BACKEND:-vllm}                                   # the chosen setup; BACKEND=hf = 4-bit model in process
VLLM_VENV=${VLLM_VENV-/ibex/user/$USER/venvs/vllm-cu12}   # VLLM_VENV= (empty) = use the container instead
VLLM_SIF=${VLLM_SIF:-/ibex/user/$USER/containers/vllm-openai.sif}
# The search models share the GPU with vLLM: let PyTorch reuse freed memory in place (less wasted to fragmentation)
export PYTORCH_CUDA_ALLOC_CONF=${PYTORCH_CUDA_ALLOC_CONF:-expandable_segments:True}
SEARCH_GPU=${SEARCH_GPU:-0}
if [ "$SEARCH_GPU" = "1" ]; then
    IFS=',' read -r -a GPU_IDS <<< "${CUDA_VISIBLE_DEVICES:-0,1}"
    [ "${#GPU_IDS[@]}" -ge 2 ] || { echo "ERROR: SEARCH_GPU=1 needs two GPUs (submit with --gpus=2)"; exit 1; }
    VLLM_DEVICE=${GPU_IDS[0]}; SEARCH_DEVICE=${GPU_IDS[1]}
    VLLM_GPU_UTIL=${VLLM_GPU_UTIL:-0.90}  # vLLM has the first GPU to itself
else
    VLLM_DEVICE=${CUDA_VISIBLE_DEVICES:-0}; SEARCH_DEVICE=${CUDA_VISIBLE_DEVICES:-0}
    VLLM_GPU_UTIL=${VLLM_GPU_UTIL:-0.78}  # vLLM's share of the A100 (weights + cache); the rest is the search
fi

free_port() { python3 -c 'import socket; s=socket.socket(); s.bind(("",0)); print(s.getsockname()[1]); s.close()'; }

module load singularity
module load python/3.11.0 >/dev/null 2>&1
unset PYTHONPATH                       # Ibex's python module points PYTHONPATH at its own packages
source "$VENV/bin/activate"
export PYTHONPATH=$PWD/src:$PWD        # this repo's code (src/) and evaluation/, without installing
python3 -c "import fastapi, uvicorn, langgraph, yaml, qdrant_client" \
    || { echo "ERROR: $VENV is missing fastapi/uvicorn/langgraph/pyyaml/qdrant-client"; exit 1; }

# Qdrant with the docs index (its own port, so it never clashes with another job on the node)
[ -d "$QDRANT_DATA" ] || { echo "ERROR: no Qdrant data at $QDRANT_DATA"; exit 1; }
# Keys for this job only: other users' jobs on the same GPU node can reach 127.0.0.1, so the search database and
# the vLLM server only answer requests that carry these random keys (new ones every job, never written to disk).
export QDRANT_API_KEY=$(python3 -c "import secrets; print(secrets.token_hex(24))")
export VLLM_API_KEY=$(python3 -c "import secrets; print(secrets.token_hex(24))")
# the review page (/admin/faq) and the monthly build: a key for this job, shown in the box below (this log is yours)
export KSL_ADMIN_TOKEN=${KSL_ADMIN_TOKEN:-$(python3 -c "import secrets; print(secrets.token_hex(16))")}

QPORT=$(free_port); GPORT=$(free_port)
singularity run --pwd /qdrant --writable-tmpfs --env QDRANT__TELEMETRY_DISABLED=true \
    --env QDRANT__SERVICE__API_KEY="$QDRANT_API_KEY" \
    --env QDRANT__SERVICE__HTTP_PORT=$QPORT --env QDRANT__SERVICE__GRPC_PORT=$GPORT \
    -B "$QDRANT_DATA:/qdrant/storage" "$QDRANT_SIF" > "logs/slurm/qdrant-$SLURM_JOB_ID.log" 2>&1 &
QPID=$!
for i in $(seq 1 60); do curl -fs "http://127.0.0.1:$QPORT/healthz" >/dev/null && break; sleep 2; done
export QDRANT_URL=http://127.0.0.1:$QPORT

if [ "${CALIBRATE:-0}" = "1" ]; then
    echo "Measuring the quick-refusal level (search only) ... | $(date)"
    python3 -m evaluation.refusal_threshold --qdrant-url "$QDRANT_URL" --collection "$KSL_COLLECTION" \
        --out "logs/refusal_threshold_$SLURM_JOB_ID" || echo "WARNING: calibration failed, continuing"
fi

VPID=""
if [ "$BACKEND" = "vllm" ]; then
    VPORT=$(free_port)
    VLLM_ARGS=(serve "${KSL_MODEL:-Qwen/Qwen3.8-27B}" --served-model-name qwen3.8-27b --host 127.0.0.1 --port "$VPORT"
               --max-model-len 16384 --gpu-memory-utilization "$VLLM_GPU_UTIL" --generation-config vllm
               --max-num-seqs "${VLLM_MAX_SEQS:-16}")   # conversations at once; the default 256 does not fit
    # Ibex compute nodes have no CUDA 12.8+ compiler (nvcc), so nothing may be compiled on the fly:
    # eager mode (no CUDA-graph capture / torch.compile) and no FlashInfer JIT kernels. VLLM_EAGER=0 turns this off
    # on a machine with nvcc (faster).
    # VLLM_QUANT=fp8 (default): 8-bit weights, ~28 GB instead of ~54 GB; benchmark 15 Dec 2026: same quality as full
    # precision (correctness 0.748 vs 0.730). VLLM_QUANT= (empty) = full precision (bf16), a little faster.
    # (bitsandbytes 4-bit is not available in vLLM 0.32.)
    VLLM_QUANT=${VLLM_QUANT-fp8}          # the chosen setup: 8-bit; VLLM_QUANT= (empty) for full precision
    [ -n "$VLLM_QUANT" ] && VLLM_ARGS+=(--quantization "$VLLM_QUANT")
    export VLLM_USE_FLASHINFER_SAMPLER=0 VLLM_ATTENTION_BACKEND=${VLLM_ATTENTION_BACKEND:-FLASH_ATTN}
    if [ "${VLLM_EAGER:-1}" = "1" ]; then
        VLLM_ARGS+=(--enforce-eager)
    else
        read -r -a EXTRA <<< "${VLLM_EXTRA:--O0}"     # CUDA graphs without torch.compile (no nvcc on Ibex)
        VLLM_ARGS+=("${EXTRA[@]}")
    fi
    if [ -n "${VLLM_VENV:-}" ]; then
        [ -x "$VLLM_VENV/bin/vllm" ] || { echo "ERROR: no vllm in $VLLM_VENV"; exit 1; }
        echo "Starting vLLM from $VLLM_VENV (${VLLM_QUANT:-bf16}, $VLLM_GPU_UTIL of the GPU) ... | $(date)"
        # its own Python (3.12) in a subshell, so the chatbot keeps the deepeval environment
        ( module load python/3.12.1 >/dev/null 2>&1; unset PYTHONPATH; source "$VLLM_VENV/bin/activate"
          export CUDA_VISIBLE_DEVICES=$VLLM_DEVICE
          vllm --version; HF_HUB_OFFLINE=1 exec vllm "${VLLM_ARGS[@]}" ) > "logs/slurm/vllm-$SLURM_JOB_ID.log" 2>&1 &
    else
        [ -f "$VLLM_SIF" ] || { echo "ERROR: no vLLM container at $VLLM_SIF (see the pull command at the top)"; exit 1; }
        echo "Starting vLLM from $VLLM_SIF (${VLLM_QUANT:-bf16}, $VLLM_GPU_UTIL of the GPU) ... | $(date)"
        HF_HUB_OFFLINE=1 CUDA_VISIBLE_DEVICES=$VLLM_DEVICE singularity exec --nv -B /ibex/user:/ibex/user \
            --env HF_HOME="$HF_HOME" "$VLLM_SIF" \
            vllm "${VLLM_ARGS[@]}" > "logs/slurm/vllm-$SLURM_JOB_ID.log" 2>&1 &
    fi
    VPID=$!
    for i in $(seq 1 120); do
        curl -fs "http://127.0.0.1:$VPORT/health" >/dev/null 2>&1 && break
        kill -0 $VPID 2>/dev/null || { echo "ERROR: vLLM stopped; see logs/slurm/vllm-$SLURM_JOB_ID.log"; exit 1; }
        sleep 10
    done
    curl -fs "http://127.0.0.1:$VPORT/health" >/dev/null || { echo "ERROR: vLLM did not start in 20 min"; exit 1; }
    echo "vLLM $(head -1 "logs/slurm/vllm-$SLURM_JOB_ID.log" | grep -oE '^[0-9][0-9.]*' || echo) is up | $(date)"
    export KSL_BACKEND=vllm KSL_VLLM_URL="http://127.0.0.1:$VPORT/v1" KSL_VLLM_MODEL=qwen3.8-27b
else
    export KSL_BACKEND=hf                 # the 4-bit model inside the chatbot (the config default is vllm)
fi

# The chatbot; the demo page is served by the chatbot itself, so the browser talks to one address only
PORT=$(free_port)
NODE=$(hostname -s)
export KSL_ALLOWED_ORIGINS=http://localhost:8000,http://127.0.0.1:8000
CUDA_VISIBLE_DEVICES=$SEARCH_DEVICE python3 -m ksl_assistant.api --host 0.0.0.0 --port "$PORT" \
    > "logs/slurm/ksl-api-$SLURM_JOB_ID.log" 2>&1 &
APID=$!
trap 'kill $APID $QPID $VPID 2>/dev/null || true' EXIT

echo "Loading the models (a few minutes) ... | $(date) | $NODE"
for i in $(seq 1 180); do
    if curl -fs "http://127.0.0.1:$PORT/health" | grep -q '"status":"ok"'; then break; fi
    if ! kill -0 $APID 2>/dev/null; then echo "ERROR: the service stopped; see logs/slurm/ksl-api-$SLURM_JOB_ID.log"; exit 1; fi
    sleep 10
done
curl -fs "http://127.0.0.1:$PORT/health"; echo
if [ "${SMOKE:-0}" = "1" ]; then
    echo "Test questions ($BACKEND) ... | $(date)"
    python3 evaluation/smoke_test.py --url "http://127.0.0.1:$PORT" --out "logs/smoke-$SLURM_JOB_ID.md" \
        --oos data/check/out_of_scope_questions.jsonl || echo "WARNING: smoke test failed"
fi
if [ "${LOADTEST:-0}" = "1" ]; then TESTS=${TESTS:-load}; fi
if [ -n "${TESTS:-}" ]; then
    # MLflow: the numbers go next to the earlier experiments (folder store, no server; evaluation/mlflow_log.py)
    if [ -z "${MLFLOW_TRACKING_URI:-}" ]; then
        MLFLOW_TRACKING_URI=/ibex/user/${USER:-$(whoami)}/ksl-ai-assistant/mlflow_tracking
        [ -d "$MLFLOW_TRACKING_URI" ] || MLFLOW_TRACKING_URI=$PWD/mlflow_tracking
        export MLFLOW_TRACKING_URI
    fi
    export MLFLOW_ALLOW_FILE_STORE=true
    # the results file's name: 1gpu / 2gpu, plus -cudagraphs (plain if/else: with set -e, a failed test in
    # $(...) would stop the job)
    if [ "$SEARCH_GPU" = "1" ]; then LABEL=2gpu; else LABEL=1gpu; fi
    if [ "${VLLM_EAGER:-1}" = "0" ]; then LABEL="$LABEL-cudagraphs"; fi
    LABEL=${TESTS_LABEL:-${LOADTEST_LABEL:-$LABEL}}
    if [ "$SEARCH_GPU" = "1" ]; then GPUS_TEXT="2 (vLLM / search)"; else GPUS_TEXT="1 (shared)"; fi
    echo "Tests '$TESTS' ($LABEL) ... | $(date)"
    python3 -u -m evaluation.checks --api "http://127.0.0.1:$PORT" --tests "$TESTS" \
        --users "${LOADTEST_USERS:-1,4,8,16,32}" --label "$LABEL" \
        --setup "GPUs: $GPUS_TEXT, \
eager: ${VLLM_EAGER:-1}, quantization: ${VLLM_QUANT:-bf16}, KSL_MAX_PARALLEL: ${KSL_MAX_PARALLEL:-8}, job $SLURM_JOB_ID" \
        || echo "WARNING: the tests failed"
    echo "Tests done: results/checks_${LABEL}_*.md | $(date)"
    exit 0
fi
cat <<MSG

==================================================================================================
The chatbot is running on $NODE, port $PORT, until about $(date -d "+$HOURS hours" +%H:%M).

1. On your Mac, open a new terminal and run (keep it open):

     ssh -N -L 8000:$NODE:$PORT $USER@ilogin.ibex.kaust.edu.sa

2. In your browser open:   http://localhost:8000/widget/demo.html
   Review page:            http://localhost:8000/admin/faq   (admin key: $KSL_ADMIN_TOKEN)
   Monthly draft (on the login node, while this runs, through the same tunnel or with --api http://$NODE:$PORT):
     KSL_ADMIN_TOKEN=$KSL_ADMIN_TOKEN python -m ksl_assistant.insights.faq_build --api http://$NODE:$PORT

Stop it early:  scancel $SLURM_JOB_ID
Questions and answers are logged to logs/chatbot/ (as in production).
==================================================================================================
MSG
sleep "$((HOURS * 3600))"
echo "Time is up: $(date)"
