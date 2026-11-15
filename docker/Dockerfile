# Image used by the Kubeflow components (and for local runs).
FROM python:3.11-slim

WORKDIR /app
COPY pyproject.toml README.md ./
COPY src ./src
RUN pip install --no-cache-dir .

CMD ["python", "-c", "import ksl_assistant; print(ksl_assistant.__version__)"]
