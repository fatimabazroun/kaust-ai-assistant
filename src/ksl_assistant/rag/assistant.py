"""The assistant's building blocks, as the RAG flow (graph.py) uses them:

    search(question) -> the 5 best chunks (hybrid search + Qwen3-Reranker-4B, retrieval/search.py) and the
                        "Question / Documentation" message the model reads
    generate(...) / generate_stream(...) -> the answer model (llm/models.py)

The message format is exactly the one the model was evaluated with in the experiments:
    Question: <question>

    Documentation:
    [1] <url>
    <chunk text>
    ...
FakeAssistant answers without any model or Qdrant (tests, the widget demo).

Libraries: threading (built in); retrieval/search.py, llm/models.py.
"""
import threading

from ..guardrails.security import neutralize
from ..prompts import load


def user_message(question: str, hits: list) -> str:
    parts = [f"Question: {neutralize(question)}", "", "Documentation:"]
    for i, h in enumerate(hits, 1):
        parts += [f"[{i}] {h.get('url', '')}", neutralize(h.get("text", "")), ""]
    return "\n".join(parts).rstrip()


def _search_result(question, hits, ms):
    return {"hits": hits, "chunk_keys": [h.get("key") for h in hits],
            "chunk_systems": [h.get("system", "") for h in hits],
            "user_message": user_message(question, hits), "search_ms": ms}


class Assistant:
    def __init__(self, s, model=None, searcher=None):
        from ..llm.models import load_model
        # Many users: the search (reranker on this GPU) runs one at a time; model calls run in parallel when a
        # vLLM server answers them (up to KSL_MAX_PARALLEL), but one at a time for the in-process model (hf), which
        # shares one lock with the search.
        self.search_lock = threading.Lock()
        parallel = max(1, int(getattr(s, "max_parallel", 8) or 1))
        self.gen_slots = (threading.BoundedSemaphore(parallel) if getattr(s, "backend", "") == "vllm"
                          else self.search_lock)
        self.lock = self.search_lock
        self.system_prompt = load(s.system_prompt)
        if searcher is None:
            from ..retrieval.search import Searcher
            searcher = Searcher(s.qdrant_url, s.collection, top_k=s.top_k, candidates=s.candidates)
        self.searcher, self.model = searcher, model or load_model(s)
        self.refuse_below = s.refuse_below           # quick refusal (graph.py); None = off
        self.description = f"{self.model.description}; search: {s.collection} (top {s.top_k} of {s.candidates})"

    def search(self, question: str) -> dict:
        out = self.searcher.search(question)
        return _search_result(question, out["hits"], sum(v for k, v in out["timing"].items() if k.endswith("_ms")))

    def generate(self, messages, max_new_tokens=None):
        return self.model.generate(messages, max_new_tokens)

    def generate_stream(self, messages, max_new_tokens=None, stop=None, usage=None):
        return self.model.generate_stream(messages, max_new_tokens, stop, usage=usage)


FAKE_HITS = {
    "ibex_fs": {"key": "systems/ibex/filesystem#user", "system": "Ibex", "page_title": "Filesystems on Ibex",
                "sections": ["Filesystems on Ibex › User storage"], "text": "Install software under /ibex/user/$USER.",
                "url": "https://docs.hpc.kaust.edu.sa/systems/ibex/filesystem.html"},
    "s3_conda": {"key": "soft_env/conda/shaheen3#install", "system": "Shaheen III",
                 "page_title": "Using conda on Shaheen III", "sections": ["Using conda › Installing Miniconda"],
                 "text": "On Shaheen III install Miniconda in $MY_SW.",
                 "url": "https://docs.hpc.kaust.edu.sa/soft_env/prog_env/python_package_management/conda/shaheen3.html"},
    "slurm": {"key": "soft_env/job_schd/slurm/commands#cancel", "system": "Ibex", "page_title": "Common Slurm commands",
              "sections": ["Common commands › Cancelling a job"], "text": "scancel <job_id> cancels a job.",
              "url": "https://docs.hpc.kaust.edu.sa/soft_env/job_schd/slurm/commands.html"},
    "contact": {"key": "contact_us#contact-us", "system": "", "page_title": "Contact us",
                "sections": ["Contact us"], "text": "Ibex: ibex@hpc.kaust.edu.sa. Shaheen III: help@hpc.kaust.edu.sa.",
                "url": "https://docs.hpc.kaust.edu.sa/contact_us.html#contact-us"},
}


class FakeAssistant:
    """No models, no Qdrant: fixed chunks and answers."""

    def __init__(self, s=None):
        from ..llm.models import FakeModel
        self.model = FakeModel()
        self.system_prompt = "fake system prompt"
        self.description = "fake assistant (KSL_BACKEND=fake)"
        self.refuse_below = None
        self.search_lock = threading.Lock()
        self.gen_slots = threading.BoundedSemaphore(max(1, int(getattr(s, "max_parallel", 8) or 1)) if s else 8)

    def search(self, question: str) -> dict:
        q = question.lower()
        if "pizza" in q or "weather" in q or "bike" in q:
            hits = []
        elif "helpdesk" in q or "support team" in q or "contact" in q:
            hits = [FAKE_HITS["contact"]]
        elif "miniconda" in q and "ibex" not in q and "shaheen" not in q:
            hits = [FAKE_HITS["ibex_fs"], FAKE_HITS["s3_conda"]]
        elif "shaheen" in q:
            hits = [FAKE_HITS["s3_conda"]]
        else:
            hits = [FAKE_HITS["slurm"]]
        return _search_result(question, hits, 0)

    def generate(self, messages, max_new_tokens=None):
        return self.model.generate(messages, max_new_tokens)

    def generate_stream(self, messages, max_new_tokens=None, stop=None, usage=None):
        return self.model.generate_stream(messages, max_new_tokens, stop, usage=usage)
