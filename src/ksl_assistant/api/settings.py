"""The chatbot's settings: configs/assistant.yaml, with any environment variable named there taking priority
(so Docker, Slurm and a laptop run the same code without editing files). The signing key comes only from the
environment (KSL_HISTORY_SECRET).

Paths are relative to KSL_HOME (default: the current folder, the repo root).
Libraries: os, dataclasses, pathlib (built in); pyyaml.
"""
import os
from dataclasses import dataclass, field
from pathlib import Path

import yaml

HOME = Path(os.environ.get("KSL_HOME", ".")).resolve()


def _config() -> dict:
    path = Path(os.environ.get("KSL_CONFIG", HOME / "configs" / "assistant.yaml"))
    if not path.is_file():
        return {}
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def _path(p) -> Path:
    p = Path(p)
    return p if p.is_absolute() else HOME / p


def _float_or_none(v):
    return None if v in (None, "", "none", "None", "off") else float(v)


def _list(v, sep: str = ",") -> list:
    if isinstance(v, (list, tuple)):                 # a YAML list
        return [str(x).strip() for x in v if str(x).strip()]
    return [x.strip() for x in str(v).split(sep) if x.strip()]


@dataclass
class Settings:
    qdrant_url: str = "http://127.0.0.1:6333"
    collection: str = "ksl_docs"
    top_k: int = 5
    candidates: int = 50
    refuse_below: float = None        # quick refusal: best reranker score below this -> refuse without the model
    far_off_below: float = 0.6        # a refusal whose best score is below this gets the short reply, no email help
    backend: str = "vllm"
    model: str = "Qwen/Qwen3.8-27B"
    model_revision: str = "main"
    adapter: str = ""
    system_prompt: str = "system_prompt_scope"   # which instructions in prompts/ (system_prompt.txt is the chosen one)
    max_new_tokens: int = 1024
    vllm_url: str = "http://127.0.0.1:8001/v1"
    vllm_model: str = "qwen3.8-27b"
    allowed_origins: list = field(default_factory=lambda: ["https://docs.hpc.kaust.edu.sa"])
    rate_limit_per_min: int = 10
    max_question_chars: int = 2000
    max_history_turns: int = 20
    max_history_chars: int = 12000
    max_body_bytes: int = 65536
    max_waiting: int = 50
    max_parallel: int = 8              # KSL_MAX_PARALLEL: answers written at once (vLLM backend; hf is always 1)
    answer_cache_size: int = 2000      # KSL_ANSWER_CACHE_SIZE: repeated first questions kept (0 = no cache)
    answer_cache_days: float = 7       # KSL_ANSWER_CACHE_DAYS: how long one is kept (a docs update clears all)
    mcp_enabled: bool = True           # KSL_MCP_ENABLED: the MCP server at /mcp (api/mcp_server.py)
    mcp_allowed_hosts: list = field(default_factory=list)   # KSL_MCP_ALLOWED_HOSTS: the public host name(s)
    mcp_rate_limit_per_min: int = 30   # KSL_MCP_RATE_LIMIT_PER_MIN: per calling address
    log_dir: Path = field(default_factory=lambda: _path("logs/chatbot"))
    log_retention_days: int = 90
    faq_file: Path = field(default_factory=lambda: _path("data/faq/faq.json"))
    faq_review_file: Path = field(default_factory=lambda: _path("data/faq/review.json"))
    starter_questions: list = field(default_factory=lambda: [
        "How do I log in to Ibex?", "How do I submit a job on Shaheen III?",
        "Where should I install my conda environments?"])
    admin_token: str = ""              # KSL_ADMIN_TOKEN: the review page and the monthly build; empty = turned off
    link_allow: list = field(default_factory=lambda: ["kaust.edu.sa", "github.com/kaust-rccl",
                                                      "app.slack.com/client/T5CEBNQBA"])
    trust_proxy: bool = False
    history_secret: str = ""

    @property
    def fake_engine(self) -> bool:
        return self.backend == "fake"

    @classmethod
    def load(cls):
        cfg = _config()
        s, m, v = cfg.get("search", {}), cfg.get("model", {}), cfg.get("service", {})
        env = os.environ.get

        def pick(var, section, key, default):
            return env(var) if env(var) is not None else section.get(key, default)

        backend = pick("KSL_BACKEND", m, "backend", "vllm")
        if env("KSL_FAKE_ENGINE") == "1":            # the old switch still works for tests
            backend = "fake"
        return cls(
            qdrant_url=pick("QDRANT_URL", s, "qdrant_url", cls.qdrant_url),
            collection=pick("KSL_COLLECTION", s, "collection", cls.collection),
            top_k=int(pick("KSL_TOP_K", s, "top_k", cls.top_k)),
            candidates=int(pick("KSL_CANDIDATES", s, "candidates", cls.candidates)),
            refuse_below=_float_or_none(pick("KSL_REFUSE_BELOW", s, "refuse_below", None)),
            far_off_below=_float_or_none(pick("KSL_FAR_OFF_BELOW", s, "far_off_below", 0.6)),
            backend=backend,
            model=pick("KSL_MODEL", m, "name", cls.model),
            model_revision=pick("KSL_MODEL_REVISION", m, "revision", cls.model_revision),
            adapter=pick("KSL_ADAPTER", m, "adapter", cls.adapter) or "",
            system_prompt=pick("KSL_SYSTEM_PROMPT", m, "system_prompt", cls.system_prompt),
            max_new_tokens=int(pick("KSL_MAX_NEW_TOKENS", m, "max_new_tokens", cls.max_new_tokens)),
            vllm_url=pick("KSL_VLLM_URL", m, "vllm_url", cls.vllm_url),
            vllm_model=pick("KSL_VLLM_MODEL", m, "vllm_model", cls.vllm_model),
            allowed_origins=_list(pick("KSL_ALLOWED_ORIGINS", v, "allowed_origins", "https://docs.hpc.kaust.edu.sa")),
            rate_limit_per_min=int(pick("KSL_RATE_LIMIT_PER_MIN", v, "rate_limit_per_min", 10)),
            max_question_chars=int(pick("KSL_MAX_QUESTION_CHARS", v, "max_question_chars", 2000)),
            max_history_turns=int(pick("KSL_MAX_HISTORY_TURNS", v, "max_history_turns", 20)),
            max_history_chars=int(pick("KSL_MAX_HISTORY_CHARS", v, "max_history_chars", 12000)),
            max_body_bytes=int(pick("KSL_MAX_BODY_BYTES", v, "max_body_bytes", 65536)),
            max_waiting=int(pick("KSL_MAX_WAITING", v, "max_waiting", 50)),
            max_parallel=int(pick("KSL_MAX_PARALLEL", v, "max_parallel", 8)),
            answer_cache_size=int(pick("KSL_ANSWER_CACHE_SIZE", v, "answer_cache_size", 2000)),
            answer_cache_days=float(pick("KSL_ANSWER_CACHE_DAYS", v, "answer_cache_days", 7)),
            mcp_enabled=str(pick("KSL_MCP_ENABLED", v, "mcp_enabled", "1")).lower() in ("1", "true", "yes", "on"),
            mcp_allowed_hosts=_list(pick("KSL_MCP_ALLOWED_HOSTS", v, "mcp_allowed_hosts", "")),
            mcp_rate_limit_per_min=int(pick("KSL_MCP_RATE_LIMIT_PER_MIN", v, "mcp_rate_limit_per_min", 30)),
            log_dir=_path(pick("KSL_LOG_DIR", v, "log_dir", "logs/chatbot")),
            log_retention_days=int(pick("KSL_LOG_RETENTION_DAYS", v, "log_retention_days", 90)),
            faq_file=_path(pick("KSL_FAQ_FILE", v, "faq_file", "data/faq/faq.json")),
            faq_review_file=_path(pick("KSL_FAQ_REVIEW_FILE", v, "faq_review_file", "data/faq/review.json")),
            starter_questions=_list(pick("KSL_STARTER_QUESTIONS", v, "starter_questions", "|".join(
                cls.__dataclass_fields__["starter_questions"].default_factory())), sep="|"),
            admin_token=env("KSL_ADMIN_TOKEN", ""),
            link_allow=_list(pick("KSL_LINK_ALLOW", v, "link_allow", "kaust.edu.sa,github.com/kaust-rccl,app.slack.com/client/T5CEBNQBA")),
            trust_proxy=str(pick("KSL_TRUST_PROXY", v, "trust_proxy", False)).lower() in ("1", "true", "yes"),
            history_secret=env("KSL_HISTORY_SECRET", ""),
        )
