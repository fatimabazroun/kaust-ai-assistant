"""The real work of each update stage, used by update.py. Same code as the tested setup:
  build_chunks  chunking/build_chunks.py (Sphinx chunks with section labels, from ksl-rag-experiments)
  build_index   vectordb/index.py (Granite + BM25 hybrid collection; unchanged chunks reuse their vectors)
  check         evaluation/retrieval_check.py (share of check questions whose page is in the top 5)
  switch_alias / delete_collection   Qdrant alias moves and clean-up

The models (Granite embedding, BM25, Qwen3-Reranker-4B) are loaded once, the first time they are needed.
Libraries: qdrant-client, torch, sentence-transformers, fastembed, transformers, sphinx.
"""
from __future__ import annotations

import os
import json
from pathlib import Path


class Steps:
    def __init__(self, cfg: dict):
        from qdrant_client import QdrantClient
        self.cfg = cfg
        self.client = QdrantClient(url=cfg["qdrant"]["url"], timeout=300, api_key=os.environ.get("QDRANT_API_KEY") or None)
        self._embedder = self._bm25 = self._searcher = None
        self._pages = set()
        self.last_index = {}

    def _device(self):
        import torch
        return "cuda" if torch.cuda.is_available() else "cpu"

    def _models(self):
        if self._embedder is None:
            from ksl_assistant.retrieval import hybrid
            self._embedder = hybrid.load_embedder(self._device())
            self._bm25 = hybrid.load_bm25()
        return self._embedder, self._bm25

    def build_chunks(self, docs_path: str) -> list[dict]:
        """Chunks from the docs. If chunks.command is set in the config, the chunking runs in that separate
        Python environment (on Ibex the docs' Sphinx lives in its own venv); otherwise in this one."""
        c = self.cfg["chunks"]
        work = Path(c["output_dir"]) / "_work"
        if work.exists():                     # a clean read every time (Sphinx would otherwise skip unchanged pages)
            import shutil
            shutil.rmtree(work)
        if c.get("command"):
            import subprocess
            cmd = c["command"].format(docs=docs_path, out=str(work), max_tokens=c.get("max_tokens", 1024),
                                      min_tokens=c.get("min_tokens", 256))
            subprocess.run(["bash", "-lc", cmd], check=True)
            with open(work / "chunks.jsonl", encoding="utf-8") as f:
                chunks = [json.loads(line) for line in f if line.strip()]
        else:
            from ksl_assistant.chunking.build_chunks import build
            chunks = build(docs_path, str(work), c.get("max_tokens", 1024), c.get("min_tokens", 256))
        self._pages = {ch["page"] for ch in chunks}
        return chunks

    def build_index(self, chunks: list[dict], collection: str, reuse_from: str | None, unchanged_keys: set) -> None:
        from ksl_assistant.vectordb.index import build_index
        embedder, bm25 = self._models()
        self.last_index = build_index(self.client, chunks, collection, embedder, bm25, reuse_from, unchanged_keys)

    def check(self, collection: str) -> float:
        from ksl_assistant.evaluation.retrieval_check import check
        from ksl_assistant.retrieval.search import Searcher
        if self._searcher is None:
            embedder, bm25 = self._models()
            self._searcher = Searcher(self.cfg["qdrant"]["url"], collection, client=self.client,
                                      embedder=embedder, bm25=bm25, device=self._device())
        with open(self.cfg["check"]["questions"], encoding="utf-8") as f:
            questions = [json.loads(line) for line in f if line.strip()]
        out = check(self._searcher.search, questions, collection, self._pages, k=self.cfg["check"].get("k", 5))
        self.last_check = out
        return out["score"]

    def switch_alias(self, alias: str, collection: str) -> None:
        """Point `alias` at `collection` in one step (delete + create in a single request)."""
        from qdrant_client import models
        ops = []
        if any(a.alias_name == alias for a in self.client.get_aliases().aliases):
            ops.append(models.DeleteAliasOperation(delete_alias=models.DeleteAlias(alias_name=alias)))
        ops.append(models.CreateAliasOperation(create_alias=models.CreateAlias(collection_name=collection,
                                                                                alias_name=alias)))
        self.client.update_collection_aliases(change_aliases_operations=ops)

    def delete_collection(self, collection: str) -> None:
        if self.client.collection_exists(collection):
            self.client.delete_collection(collection)
