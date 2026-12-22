# Kubernetes (placeholders)

A starting point for running the assistant on a Kubernetes cluster (KSL's own, or a cloud one such as GKE).
**Not tested yet**: the tested deployment is Docker Compose (`infrastructure/docker/`, `docs/deploy.md`). Every
value marked `CHANGE ME` must be set; the parts match the Docker setup one to one.

| File | What it runs |
|---|---|
| `namespace.yaml` | the `ksl-assistant` namespace |
| `secrets.example.yaml` | the keys (`QDRANT_API_KEY`, `VLLM_API_KEY`, `KSL_HISTORY_SECRET`, `KSL_ADMIN_TOKEN`): copy, fill in, never commit the filled copy |
| `qdrant.yaml` | the vector database (one replica, its own disk; only reachable inside the namespace) |
| `vllm.yaml` | the answer model (Qwen3.8-27B, 8-bit) on one GPU; or use `kserve-vllm.yaml` instead |
| `kserve-vllm.yaml` | the same model served by KServe (Kubeflow's model serving), if the cluster has KServe |
| `chatbot.yaml` | the chatbot service (API, widget, MCP at `/mcp`, search models on a second GPU) |
| `ingress.yaml` | HTTPS for the public name; `/admin/` limited to the KAUST network |
| `cronjobs.yaml` | the monthly ready-answer draft and the daily security / usage report |
| `network-policy.yaml` | only the chatbot may talk to Qdrant and vLLM |

Order: `kubectl apply -f namespace.yaml`, then the filled secrets, then the rest. The docs update
(`ingestion/update.py`) runs as a Job started by the docs repository's workflow (`infrastructure/github/`).

Scaling: the chatbot can run as several copies (each has its own answer cache; a shared Redis cache is a
recommendation). vLLM scales by adding GPU replicas behind its Service; Qdrant stays one replica at this size.
