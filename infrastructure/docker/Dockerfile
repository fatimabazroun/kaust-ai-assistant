# KSL Assistant image: the chatbot service, the docs-index update, and the Kubeflow components (same code).
# Build from the repo root:   docker build -f infrastructure/docker/Dockerfile -t ksl-assistant:latest .
# Run with infrastructure/docker/docker-compose.yml (Qdrant + chatbot + indexer). On Ibex:
#   singularity build ksl-assistant.sif docker-daemon://ksl-assistant:latest
#
# The image holds the code, the instructions and the widget only. Large or changing data is mounted:
#   /cache/hf     Hugging Face models (Qwen3.8-27B, Qwen3-Reranker-4B, Granite embedding), downloaded once
#   /app/data     chunks of each docs build, the approved "Popular this month" list
#   /app/logs     review logs, update logs
# GPU: the NVIDIA container toolkit on the host and a driver that supports CUDA 12.8.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    HF_HOME=/cache/hf FASTEMBED_CACHE=/cache/fastembed KSL_HOME=/app

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl git && rm -rf /var/lib/apt/lists/*

# torch for CUDA 12.8 first (its own index), then the package with the service, model and update extras
RUN pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu128
COPY pyproject.toml README.md ./
COPY src ./src
RUN pip install ".[serve,models,update]"
COPY configs ./configs
COPY infrastructure/docker/index_docs.sh ./infrastructure/docker/index_docs.sh
COPY data/check ./data/check

# Run as a normal user, not root
RUN useradd --create-home --uid 1000 ksl \
 && mkdir -p /app/logs /app/data/faq /app/data/chunks /cache/hf /cache/fastembed /cache/pydeps \
 && chown -R ksl /app/logs /app/data /cache
USER ksl

EXPOSE 8000
# The models take a few minutes to load: /health says "ok" once they are ready
HEALTHCHECK --interval=30s --timeout=5s --start-period=900s --retries=3 \
  CMD curl -fs http://127.0.0.1:8000/health | grep -q '"status":"ok"' || exit 1
# One worker: the models are loaded once
CMD ["python", "-m", "ksl_assistant.api", "--host", "0.0.0.0", "--port", "8000"]
