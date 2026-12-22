"""The reranker scores at the last token only (no full-vocabulary logits) and gives the same scores as before;
when the shared GPU is full it frees the cache and retries in smaller pieces. Needs torch + transformers."""
import pytest

torch = pytest.importorskip("torch")
transformers = pytest.importorskip("transformers")

from ksl_assistant.retrieval.reranker import Qwen3Reranker  # noqa: E402


class Tok:      # character "tokens", padded on the left like the real tokenizer
    def encode(self, t, add_special_tokens=False):
        return [ord(c) % 400 + 50 for c in t[:20]]

    def __call__(self, texts, **k):
        return {"input_ids": [[ord(c) % 400 + 50 for c in t[-k["max_length"]:]] for t in texts]}

    def pad(self, d, padding=True, return_tensors="pt"):
        m = max(map(len, d["input_ids"]))

        class B(dict):
            def to(self, dev):
                return self
        return B(input_ids=torch.tensor([[0] * (m - len(x)) + x for x in d["input_ids"]]),
                 attention_mask=torch.tensor([[0] * (m - len(x)) + [1] * len(x) for x in d["input_ids"]]))


def _reranker(model):
    r = Qwen3Reranker.__new__(Qwen3Reranker)
    r.torch, r.device, r.batch_size, r.max_length = torch, "cpu", 3, 120
    r.tokenizer, r.model, r.yes, r.no, r.prefix, r.suffix = Tok(), model, 77, 123, "pre", "suf"
    return r


def test_same_scores_with_less_memory_and_recovers_from_a_full_gpu():
    torch.manual_seed(1)
    cfg = transformers.Qwen3Config(vocab_size=500, hidden_size=64, intermediate_size=128, num_hidden_layers=2,
                                   num_attention_heads=4, num_key_value_heads=2, head_dim=16,
                                   max_position_embeddings=4096, tie_word_embeddings=False)
    model = transformers.Qwen3ForCausalLM(cfg).eval()
    with torch.no_grad():
        for p in model.parameters():
            p.normal_(0, 0.3)
    docs = ["short doc", "a longer document about Slurm job scripts and GPUs " * 2, "mid length doc", "x",
            "storage quotas on ibex scratch", "another one with different length text"]
    new = _reranker(model).scores("how do I submit", docs)

    class FullLogitsOnly(torch.nn.Module):      # the old way: the whole model's .logits, last position
        def __init__(self, m):
            super().__init__()
            self.m = m

        def forward(self, **b):
            return self.m(**b)
    old = _reranker(FullLogitsOnly(model)).scores("how do I submit", docs)
    assert len(set(round(x, 4) for x in new)) > 1                     # the documents really score differently
    assert max(abs(a - b) for a, b in zip(old, new)) < 1e-5

    r, calls = _reranker(model), {"n": 0}
    real = r._last_logits

    def full_once(idx, ids):
        calls["n"] += 1
        if calls["n"] == 1:
            raise torch.OutOfMemoryError("GPU full")
        return real(idx, ids)
    r._last_logits = full_once
    assert max(abs(a - b) for a, b in zip(r.scores("how do I submit", docs), new)) < 1e-5
