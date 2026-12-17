"""The search the chatbot and the update check use: question -> the best chunks.

    Granite question vector + BM25 question vector -> hybrid search (50 candidates, RRF k=2)
    -> Qwen3-Reranker-4B re-scores the 50 -> the top k (5)

It searches the alias the update moves (configs: qdrant.alias), so a docs update reaches the chatbot without a
restart. Each hit carries the chunk's payload (key, text, url, system, page...) from Qdrant itself, so nothing else
has to be reloaded when the index changes.

Libraries: qdrant-client, torch (device), and hybrid.py / reranker.py.
"""
import os
import time

from . import hybrid


class Searcher:
    def __init__(self, qdrant_url: str, collection: str, top_k: int = 5, candidates: int = 50,
                 reranker_batch: int = 8, device: str = None, client=None, embedder=None, bm25=None, reranker=None):
        if device is None:
            import torch
            device = "cuda" if torch.cuda.is_available() else "cpu"
        if client is None:
            from qdrant_client import QdrantClient
            client = QdrantClient(url=qdrant_url, timeout=300, api_key=os.environ.get("QDRANT_API_KEY") or None)
        self.client, self.collection, self.top_k, self.candidates = client, collection, top_k, candidates
        self.embedder = embedder or hybrid.load_embedder(device)
        self.embedder.encode_query(["warm-up"], normalize_embeddings=True)     # first GPU call is slow
        self.bm25 = bm25 or hybrid.load_bm25()
        if reranker is None:
            from .reranker import Qwen3Reranker
            reranker = Qwen3Reranker(device, batch_size=reranker_batch)
        self.reranker = reranker

    def search(self, question: str, k: int = None, collection: str = None) -> dict:
        """{"hits": [{"key", "text", "url", "system", "page", "score", "rank"}...], "timing": {...}}"""
        t0 = time.perf_counter()
        dvec = hybrid.dense_query(self.embedder, question)
        svec = hybrid.bm25_query(self.bm25, question)
        t1 = time.perf_counter()
        cands = hybrid.ranked(self.client, collection or self.collection, dvec, svec)[: self.candidates]
        t2 = time.perf_counter()
        scores = self.reranker.scores(question, [h.payload["text"] for h in cands]) if cands else []
        order = sorted(range(len(cands)), key=lambda i: -scores[i])[: (k or self.top_k)]
        t3 = time.perf_counter()
        hits = [{**{f: cands[i].payload.get(f) for f in ("key", "text", "url", "system", "page", "page_title", "sections")},
                 "score": round(float(scores[i]), 4), "rank": r} for r, i in enumerate(order, 1)]
        return {"hits": hits, "timing": {"embed_ms": round((t1 - t0) * 1000), "search_ms": round((t2 - t1) * 1000),
                                         "rerank_ms": round((t3 - t2) * 1000), "candidates": len(cands)}}
