"""Index -> search -> check with Qdrant's in-memory mode and small fake models (no GPU, no downloads)."""
import numpy as np
from qdrant_client import QdrantClient

from ksl_assistant.evaluation.retrieval_check import check, page_of
from ksl_assistant.retrieval.search import Searcher
from ksl_assistant.vectordb.index import build_index

WORDS = ["gpu", "sbatch", "quota", "conda", "shaheen", "ibex", "scratch", "module"]


def vec(text):
    v = np.array([text.lower().count(w) for w in WORDS], dtype=float) + 0.01
    return v / np.linalg.norm(v)


class FakeEmbedder:
    def __init__(self):
        self.encoded = 0

    def encode_document(self, texts, **kw):
        self.encoded += len(texts)
        return np.array([vec(t) for t in texts])

    def encode_query(self, texts, **kw):
        return np.array([vec(t) for t in texts])


class Sparse:
    def __init__(self, idx, val):
        self.indices, self.values = np.array(idx), np.array(val)


class FakeBM25:
    avg_len = 10.0

    def embed(self, texts):
        for t in texts:
            idx = [i for i, w in enumerate(WORDS) if w in t.lower()] or [0]
            yield Sparse(idx, [1.0] * len(idx))

    def query_embed(self, text):
        yield from self.embed([text])


class FakeReranker:
    def scores(self, q, docs):
        return [float(vec(q) @ vec(d)) for d in docs]


def chunk(page, i, text):
    import uuid
    key = f"{page}#{i}"
    return {"id": str(uuid.uuid5(uuid.NAMESPACE_URL, key)), "key": key, "page": page, "text": text, "system": "Ibex",
            "url": f"https://docs.hpc.kaust.edu.sa/{page}.html#s{i}"}


CHUNKS = [chunk("jobs/gpu", 1, "Request a gpu with sbatch --gpus"), chunk("storage/quota", 1, "Check your quota on scratch"),
          chunk("python/conda", 1, "Install conda on ibex"), chunk("modules/list", 1, "module avail lists modules")]


def test_index_reuses_unchanged_vectors_and_check_finds_pages():
    client = QdrantClient(":memory:")
    emb, bm25 = FakeEmbedder(), FakeBM25()
    first = build_index(client, CHUNKS, "docs_a", emb, bm25)
    assert first == {"chunks": 4, "embedded": 4, "reused": 0, "bm25_avg_len": 10.0}

    changed = CHUNKS[:3] + [chunk("modules/list", 1, "module avail and module load")]
    second = build_index(client, changed, "docs_b", emb, bm25, reuse_from="docs_a",
                         unchanged_keys={c["key"] for c in CHUNKS[:3]})
    assert second["embedded"] == 1 and second["reused"] == 3 and emb.encoded == 5

    s = Searcher("", "docs_b", top_k=2, client=client, embedder=emb, bm25=bm25, reranker=FakeReranker(), device="cpu")
    hits = s.search("how do I get a gpu with sbatch")["hits"]
    assert hits[0]["key"] == "jobs/gpu#1" and hits[0]["url"].endswith("jobs/gpu.html#s1")

    questions = [{"id": "q1", "question": "gpu sbatch", "source_url": "https://docs.hpc.kaust.edu.sa/jobs/gpu.html"},
                 {"id": "q2", "question": "quota scratch", "source_url": "https://docs.hpc.kaust.edu.sa/storage/quota.html#x"},
                 {"id": "q3", "question": "old page", "source_url": "https://docs.hpc.kaust.edu.sa/gone/page.html"}]
    out = check(s.search, questions, "docs_b", {c["page"] for c in changed}, k=2)
    assert out["score"] == 1.0 and out["questions"] == 2 and out["skipped_missing_page"] == 1


def test_never_overwrites():
    client = QdrantClient(":memory:")
    build_index(client, CHUNKS, "docs_a", FakeEmbedder(), FakeBM25())
    try:
        build_index(client, CHUNKS, "docs_a", FakeEmbedder(), FakeBM25())
        assert False
    except RuntimeError as e:
        assert "already exists" in str(e)


def test_page_of():
    assert page_of("https://docs.hpc.kaust.edu.sa/systems/ibex/filesystem.html#home") == "systems/ibex/filesystem"
