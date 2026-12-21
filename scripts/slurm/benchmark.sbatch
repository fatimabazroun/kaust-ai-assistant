#!/bin/bash
# The 200-question benchmark on Ibex, in two phases (two jobs: the judges need the whole GPU).
#
#   1. answers: the questions through the real chatbot flow (search + quick refusal + answer model)
#      sbatch --export=ALL,PHASE=answers,BACKEND=vllm,VLLM_VENV=/ibex/user/$USER/venvs/vllm-cu12,\
#RUNS="vllm_current:system_prompt vllm_scope:system_prompt_scope" scripts/slurm/benchmark.sbatch
#      RUNS = run names, each with the instructions file it uses (run:instructions); all share one model server.
#      BACKEND=hf for the 4-bit model inside the process (no vLLM); VLLM_QUANT=bitsandbytes for vLLM in 4 bits.
#
#   2. judge: refusals, faithfulness (llama3.1:70b) and correctness (llama3.3:70b), as in the experiments, then
#      answer relevancy + context precision (llama3.1:70b, quality.py). Every step skips answers already scored,
#      so on a run that was judged before only the new scores are added.
#      sbatch --time=24:00:00 --export=ALL,PHASE=judge,RUNS="vllm_current vllm_scope" scripts/slurm/benchmark.sbatch
#      (resumable: if it hits the time limit, submit the same command again)
#
#   3. report (login node, seconds):
#      python -m ksl_assistant.evaluation.benchmark.report <baseline folder>=<file> results/benchmark/vllm_current \
#          results/benchmark/vllm_scope --out results/benchmark/report.md
#
# Outputs: results/benchmark/<run>/ (answers, scores), logs/slurm/ksl-bench-<job>.out
#SBATCH --job-name=ksl-bench
#SBATCH --time=06:00:00
#SBATCH --gpus=1
#SBATCH --constraint=a100
#SBATCH --exclude=gpu203-02-r
#SBATCH --mem=110G
#SBATCH --cpus-per-task=8
#SBATCH --output=logs/slurm/%x-%j.out
#SBATCH --error=logs/slurm/%x-%j.err

set -euo pipefail
mkdir -p logs/slurm results/benchmark
PHASE=${PHASE:?set PHASE=answers or PHASE=judge}
RUNS=${RUNS:?set RUNS, e.g. "vllm_current:system_prompt vllm_scope:system_prompt_scope"}
VENV=${VENV:-/ibex/user/$USER/venvs/deepeval}
export HF_HOME=${HF_HOME:-/ibex/user/$USER/hf_cache}
export FASTEMBED_CACHE=${FASTEMBED_CACHE:-/ibex/user/$USER/cache/fastembed}
export KSL_HOME=$PWD

free_port() { python3 -c 'import socket; s=socket.socket(); s.bind(("",0)); print(s.getsockname()[1]); s.close()'; }
PIDS=()
trap 'kill "${PIDS[@]}" 2>/dev/null || true' EXIT

module load singularity
module load python/3.11.0 >/dev/null 2>&1
unset PYTHONPATH
source "$VENV/bin/activate"
export PYTHONPATH=$PWD/src
echo "Benchmark $PHASE: $RUNS | $(date) | $(hostname -s)"

if [ "$PHASE" = "answers" ]; then
    # --- Qdrant with the docs index ---
    QDRANT_SIF=${QDRANT_SIF:-/ibex/user/$USER/containers/qdrant-v1.19.1.sif}
    QDRANT_DATA=${QDRANT_DATA:-/ibex/user/$USER/qdrant_storage/index_update/ksl_docs}
    export KSL_COLLECTION=${KSL_COLLECTION:-ksl_docs}
    # keys for this job only (other jobs on the node can reach 127.0.0.1); see serve_chatbot.sbatch
    export QDRANT_API_KEY=$(python3 -c "import secrets; print(secrets.token_hex(24))")
    export VLLM_API_KEY=$(python3 -c "import secrets; print(secrets.token_hex(24))")
    QPORT=$(free_port); GPORT=$(free_port)
    singularity run --pwd /qdrant --writable-tmpfs --env QDRANT__TELEMETRY_DISABLED=true \
        --env QDRANT__SERVICE__API_KEY="$QDRANT_API_KEY" \
        --env QDRANT__SERVICE__HTTP_PORT=$QPORT --env QDRANT__SERVICE__GRPC_PORT=$GPORT \
        -B "$QDRANT_DATA:/qdrant/storage" "$QDRANT_SIF" > "logs/slurm/qdrant-$SLURM_JOB_ID.log" 2>&1 &
    PIDS+=($!)
    for i in $(seq 1 60); do curl -fs "http://127.0.0.1:$QPORT/healthz" >/dev/null && break; sleep 2; done
    export QDRANT_URL=http://127.0.0.1:$QPORT

    # --- the answer model ---
    export KSL_BACKEND=${BACKEND:-vllm}
    if [ "$KSL_BACKEND" = "vllm" ]; then
        VLLM_VENV=${VLLM_VENV:?set VLLM_VENV, e.g. /ibex/user/$USER/venvs/vllm-cu12}
        VPORT=$(free_port)
        # as in serve_chatbot.sbatch: 0.78 of the GPU, 16 at once, eager mode (no nvcc on Ibex compute nodes)
        ( module load python/3.12.1 >/dev/null 2>&1; unset PYTHONPATH; source "$VLLM_VENV/bin/activate"
          export VLLM_USE_FLASHINFER_SAMPLER=0 VLLM_ATTENTION_BACKEND=FLASH_ATTN HF_HUB_OFFLINE=1
          vllm --version; exec vllm serve "${KSL_MODEL:-Qwen/Qwen3.8-27B}" --served-model-name qwen3.8-27b \
            --host 127.0.0.1 --port "$VPORT" --max-model-len 16384 --gpu-memory-utilization "${VLLM_GPU_UTIL:-0.78}" \
            --generation-config vllm --max-num-seqs "${VLLM_MAX_SEQS:-16}" --enforce-eager \
            ${VLLM_QUANT:+--quantization "$VLLM_QUANT"}
        ) > "logs/slurm/vllm-$SLURM_JOB_ID.log" 2>&1 &
        PIDS+=($!)
        for i in $(seq 1 120); do
            curl -fs "http://127.0.0.1:$VPORT/health" >/dev/null 2>&1 && break
            kill -0 "${PIDS[-1]}" 2>/dev/null || { echo "ERROR: vLLM stopped; see logs/slurm/vllm-$SLURM_JOB_ID.log"; exit 1; }
            sleep 10
        done
        export KSL_VLLM_URL="http://127.0.0.1:$VPORT/v1" KSL_VLLM_MODEL=qwen3.8-27b
        echo "vLLM up | $(date)"
    fi

    for item in $RUNS; do
        run=${item%%:*}; prompt=${item#*:}; [ "$prompt" = "$item" ] && prompt=system_prompt
        echo; echo "=== $run (instructions: $prompt) | $(date)"
        KSL_SYSTEM_PROMPT=$prompt python3 -u -m ksl_assistant.evaluation.benchmark.answer --run "$run" ${LIMIT:+--limit $LIMIT}
    done

elif [ "$PHASE" = "judge" ]; then
    # --- Ollama with the judge models (as in the experiments) ---
    OLLAMA_SIF=${OLLAMA_SIF:-/ibex/user/$USER/containers/ollama.sif}
    export OLLAMA_MODELS=${OLLAMA_MODELS:-/ibex/user/$USER/ollama_models_scratch}
    OPORT=$(free_port)
    export OLLAMA_HOST=127.0.0.1:$OPORT
    # --env: the container sets its own OLLAMA_HOST (0.0.0.0:11434), which would win over ours
    singularity exec --nv -B /ibex/user:/ibex/user --env OLLAMA_HOST="$OLLAMA_HOST" --env OLLAMA_MODELS="$OLLAMA_MODELS" \
        "$OLLAMA_SIF" ollama serve > "logs/slurm/ollama-$SLURM_JOB_ID.log" 2>&1 &
    PIDS+=($!)
    for i in $(seq 1 60); do curl -fs "http://$OLLAMA_HOST/api/tags" >/dev/null && break; sleep 2; done
    curl -fs "http://$OLLAMA_HOST/api/tags" >/dev/null \
        || { echo "ERROR: Ollama is not answering at $OLLAMA_HOST; see logs/slurm/ollama-$SLURM_JOB_ID.log"; exit 1; }
    for m in llama3.1:70b llama3.3:70b; do
        curl -fs "http://$OLLAMA_HOST/api/tags" | grep -q "\"$m\"" || { echo "ERROR: judge model $m not found in $OLLAMA_MODELS"; exit 1; }
    done
    echo "Ollama up at $OLLAMA_HOST with both judge models | $(date)"

    for item in $RUNS; do
        run=${item%%:*}; dir=results/benchmark/$run
        [ -f "$dir/$run.jsonl" ] || { echo "ERROR: no answers in $dir (run PHASE=answers first)"; exit 1; }
        echo; echo "=== $run: refusals | $(date)"
        JUDGE_MODEL=llama3.1:70b python3 -u -m ksl_assistant.evaluation.benchmark.refusals --results-dir "$dir" --model-file "$run"
        echo "=== $run: faithfulness | $(date)"
        JUDGE_MODEL=llama3.1:70b python3 -u -m ksl_assistant.evaluation.benchmark.faithfulness --results-dir "$dir" --model-file "$run"
        echo "=== $run: correctness | $(date)"
        JUDGE_MODEL=llama3.3:70b python3 -u -m ksl_assistant.evaluation.benchmark.correctness --results-dir "$dir" --model-file "$run"
        echo "=== $run: answer relevancy + context precision | $(date)"
        JUDGE_MODEL=llama3.1:70b python3 -u -m ksl_assistant.evaluation.benchmark.quality --results-dir "$dir" --model-file "$run"
    done
    python3 -m ksl_assistant.evaluation.benchmark.report $(for item in $RUNS; do echo "results/benchmark/${item%%:*}"; done) \
        --out "results/benchmark/report-$SLURM_JOB_ID.md"
    # MLflow: the numbers go next to the earlier experiments (folder store, no server; evaluation/mlflow_log.py)
    if [ -z "${MLFLOW_TRACKING_URI:-}" ]; then
        MLFLOW_TRACKING_URI=/ibex/user/${USER:-$(whoami)}/ksl-ai-assistant/mlflow_tracking
        [ -d "$MLFLOW_TRACKING_URI" ] || MLFLOW_TRACKING_URI=$PWD/mlflow_tracking
        export MLFLOW_TRACKING_URI
    fi
    export MLFLOW_ALLOW_FILE_STORE=true
    for item in $RUNS; do
        python3 -c "from ksl_assistant.evaluation.mlflow_log import try_log; try_log('benchmark', 'results/benchmark/${item%%:*}')"
    done
else
    echo "ERROR: PHASE must be answers or judge"; exit 1
fi
echo; echo "Done | $(date)"
