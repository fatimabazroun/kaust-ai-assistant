"""Load chunks into a NEW Qdrant collection, set up exactly like the tested one (ksl-rag-experiments,
index_chunks.py): dense "dense" (Granite, cosine) + sparse "bm25" (Qdrant BM25, IDF applied by Qdrant).

For the automatic update: unchanged chunks copy their dense vector from the live collection (same chunk id), so only
new and changed chunks go through the embedding model. BM25 vectors are cheap and recomputed for all chunks, because
their average chunk length is measured on the whole new set.

Never overwrites: stops if the collection already exists. Checks that every chunk was stored.
Libraries: qdrant-client, sentence-transformers (through hybrid.py), fastembed (BM25).
"""
from qdrant_client import models

from ksl_assistant.retrieval import hybrid

BATCH = 64


def _payload(chunks):
    """Chunk fields stored in Qdrant, plus "source" / "chunk_index" in the form the search code has always used."""
    per_page, out = {}, []
    for c in chunks:
        p = dict(c)
        p["source"] = c["page"] + ".rst"
        p["chunk_index"] = per_page.get(c["page"], 0)
        per_page[c["page"]] = p["chunk_index"] + 1
        out.append(p)
    return out


def _reused_dense(client, collection, ids):
    """Dense vectors of `ids` from an existing collection: {id: vector}."""
    found = {}
    for i in range(0, len(ids), 256):
        for p in client.retrieve(collection_name=collection, ids=ids[i:i + 256], with_vectors=["dense"],
                                 with_payload=False):
            vec = p.vector["dense"] if isinstance(p.vector, dict) else p.vector
            found[str(p.id)] = vec
    return found


def build_index(client, chunks, collection, embedder, bm25, reuse_from=None, unchanged_keys=()) -> dict:
    """Create `collection` with every chunk. Returns counts and the BM25 average length used."""
    if client.collection_exists(collection):
        raise RuntimeError(f"collection {collection} already exists (nothing is overwritten)")
    payloads = _payload(chunks)
    texts = [c["text"] for c in chunks]

    reuse = {}
    if reuse_from and unchanged_keys and client.collection_exists(reuse_from):
        reuse = _reused_dense(client, reuse_from, [c["id"] for c in chunks if c["key"] in unchanged_keys])
    todo = [i for i, c in enumerate(chunks) if c["id"] not in reuse]
    dense = [None] * len(chunks)
    if todo:
        encode = getattr(embedder, "encode_document", None) or embedder.encode
        new = encode([texts[i] for i in todo], batch_size=16, normalize_embeddings=True, convert_to_numpy=True)
        for i, v in zip(todo, new):
            dense[i] = v.tolist()
    for i, c in enumerate(chunks):
        if dense[i] is None:
            dense[i] = list(reuse[c["id"]])
    size = len(dense[0])

    avg_len = bm25.token_count(texts) / len(texts) if hasattr(bm25, "token_count") else None
    if avg_len:
        bm25.avg_len = avg_len
    sparse = hybrid.bm25_documents(bm25, texts)

    client.create_collection(
        collection_name=collection,
        vectors_config={"dense": models.VectorParams(size=size, distance=models.Distance.COSINE)},
        sparse_vectors_config={"bm25": models.SparseVectorParams(modifier=models.Modifier.IDF)},
    )
    for i in range(0, len(chunks), BATCH):
        client.upsert(collection_name=collection, wait=True, points=[
            models.PointStruct(id=p["id"], vector={"dense": dense[i + j], "bm25": sparse[i + j]}, payload=p)
            for j, p in enumerate(payloads[i:i + BATCH])])
    stored = client.count(collection_name=collection, exact=True).count
    if stored != len(chunks):
        client.delete_collection(collection)
        raise RuntimeError(f"{stored} chunks stored, {len(chunks)} expected; the new collection was removed")
    return {"chunks": len(chunks), "embedded": len(todo), "reused": len(chunks) - len(todo),
            "bm25_avg_len": avg_len or getattr(bm25, "avg_len", None)}
