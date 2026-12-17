"""Hybrid search in Qdrant: Granite dense vectors + BM25 sparse vectors, fused with Reciprocal Rank Fusion (k = 2),
50 candidates. The same settings as the retrieval study (ksl-rag-experiments, src/retrieval/hybrid_retrieval.py),
keeping only the mode that was chosen (rrf2).

Collection layout (vectordb/index.py builds it):
  "dense"  Granite-Embedding-English-R2, cosine
  "bm25"   Qdrant BM25 sparse vector (fastembed "Qdrant/bm25", k1 = 1.2, b = 0.75), IDF applied by Qdrant

Libraries: qdrant-client (search), fastembed (BM25 encoder).
"""
import os

from qdrant_client import models

EMBED_MODEL = "ibm-granite/granite-embedding-english-r2"
MAX_SEQ_LENGTH = 4096
DEPTH = 50                      # candidates per search branch
BM25_MODEL = "Qdrant/bm25"
BM25_K1, BM25_B, BM25_AVG_LEN = 1.2, 0.75, 283.0


def load_bm25(avg_len: float = BM25_AVG_LEN):
    """Qdrant's BM25 encoder from the local cache (FASTEMBED_CACHE); compute nodes may have no internet."""
    from fastembed.sparse.bm25 import Bm25
    cache = os.environ.get("FASTEMBED_CACHE", f"/ibex/user/{os.environ.get('USER', '')}/cache/fastembed")
    return Bm25(BM25_MODEL, cache_dir=cache, k=BM25_K1, b=BM25_B, avg_len=avg_len, local_files_only=True)


def load_embedder(device: str):
    from sentence_transformers import SentenceTransformer
    embedder = SentenceTransformer(EMBED_MODEL, device=device, model_kwargs={"torch_dtype": "auto", "use_safetensors": True})
    embedder.max_seq_length = MAX_SEQ_LENGTH
    return embedder


def to_sparse(emb):
    return models.SparseVector(indices=emb.indices.tolist(), values=emb.values.tolist())


def bm25_documents(bm25, texts):
    """BM25 vectors for the chunks (term-frequency part; Qdrant applies IDF at search time)."""
    return [to_sparse(e) for e in bm25.embed(texts)]


def bm25_query(bm25, text):
    return to_sparse(next(iter(bm25.query_embed(text))))


def dense_query(embedder, text):
    return embedder.encode_query([text], normalize_embeddings=True, convert_to_numpy=True)[0].tolist()


def ranked(client, collection, dvec, svec, depth=DEPTH):
    """Up to `depth` chunks for one question, best first, with payload (RRF k = 2 over both branches)."""
    prefetch = [models.Prefetch(query=dvec, using="dense", limit=depth, params=models.SearchParams(exact=True)),
                models.Prefetch(query=svec, using="bm25", limit=depth)]
    return client.query_points(collection_name=collection, prefetch=prefetch,
                               query=models.RrfQuery(rrf=models.Rrf(k=2)), limit=depth, with_payload=True).points
