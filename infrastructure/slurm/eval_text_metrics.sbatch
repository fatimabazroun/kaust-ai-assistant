#!/bin/bash
# Text-overlap evaluation (BLEU / ROUGE / exact match / token F1). CPU only, no GPU needed.
# Submit from the repo root:   sbatch infrastructure/slurm/eval_text_metrics.sbatch
# Use another config:          sbatch infrastructure/slurm/eval_text_metrics.sbatch configs/my_eval.yaml

#SBATCH --job-name=ksl-eval-text
#SBATCH --time=00:30:00
#SBATCH --cpus-per-task=4
#SBATCH --mem=8G
#SBATCH --output=logs/slurm/%x-%j.out
#SBATCH --error=logs/slurm/%x-%j.err

set -euo pipefail

CONFIG=${1:-configs/eval_text_metrics.yaml}
VENV=${VENV:-/ibex/user/$USER/venvs/ksl-assistant}

mkdir -p logs/slurm
source "$VENV/bin/activate"

echo "Job $SLURM_JOB_ID on $(hostname) | config: $CONFIG | $(date)"
python -m evaluation.text_metrics --config "$CONFIG"
echo "Finished: $(date)"
