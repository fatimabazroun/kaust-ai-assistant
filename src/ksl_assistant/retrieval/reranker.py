"""Qwen3-Reranker-4B: re-scores the 50 search candidates (chosen in the reranker comparison, Dec 2026: 475 facts
found vs 449 for GTE; training it did not help, so the base model is used).

The model reads instruction + question + chunk; its probability of answering "yes" is the score (0 to 1).
Chunks are scored shortest-first so each batch holds chunks of similar length (less padding, same scores).
Same code as ksl-rag-experiments, src/experiments/model_experiments/retriever.py.

Libraries: torch, transformers.
"""
QWEN3_RERANKER = "Qwen/Qwen3-Reranker-4B"
INSTRUCTION = ("Given a question from a user of the KAUST Supercomputing Lab (Ibex and Shaheen III), "
               "judge whether the documentation passage contains the information that answers it")


class Qwen3Reranker:
    def __init__(self, device: str, name: str = QWEN3_RERANKER, batch_size: int = 8, max_length: int = 2048,
                 revision: str = "main"):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
        self.torch, self.device, self.batch_size, self.max_length = torch, device, batch_size, max_length
        self.tokenizer = AutoTokenizer.from_pretrained(name, padding_side="left", revision=revision)
        try:                                   # transformers 5 calls it dtype; 4.x called it torch_dtype
            model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16, revision=revision, use_safetensors=True)
        except TypeError:
            model = AutoModelForCausalLM.from_pretrained(name, torch_dtype=torch.bfloat16, revision=revision, use_safetensors=True)
        self.model = model.to(device).eval()
        self.yes = self.tokenizer.convert_tokens_to_ids("yes")
        self.no = self.tokenizer.convert_tokens_to_ids("no")
        self.prefix = ("<|im_start|>system\nJudge whether the Document meets the requirements based on the Query and "
                       "the Instruct provided. Note that the answer can only be \"yes\" or \"no\".<|im_end|>\n"
                       "<|im_start|>user\n")
        self.suffix = "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"
        self.name = name

    def scores(self, query: str, documents: list) -> list:
        torch = self.torch
        pre = self.tokenizer.encode(self.prefix, add_special_tokens=False)
        suf = self.tokenizer.encode(self.suffix, add_special_tokens=False)
        texts = [f"<Instruct>: {INSTRUCTION}\n<Query>: {query}\n<Document>: {d}" for d in documents]
        ids = self.tokenizer(texts, padding=False, truncation="longest_first", return_attention_mask=False,
                             max_length=self.max_length - len(pre) - len(suf), add_special_tokens=False)["input_ids"]
        ids = [pre + x + suf for x in ids]
        order = sorted(range(len(ids)), key=lambda i: len(ids[i]))
        out = [0.0] * len(ids)
        for b in range(0, len(order), self.batch_size):
            idx = order[b:b + self.batch_size]
            batch = self.tokenizer.pad({"input_ids": [ids[i] for i in idx]}, padding=True,
                                       return_tensors="pt").to(self.device)
            with torch.no_grad():
                logits = self.model(**batch).logits[:, -1, :]
            pair = torch.stack([logits[:, self.no], logits[:, self.yes]], dim=1).float()
            for i, score in zip(idx, torch.nn.functional.softmax(pair, dim=1)[:, 1].tolist()):
                out[i] = score
        return out
