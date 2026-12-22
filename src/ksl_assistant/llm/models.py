"""The answer model, behind one small interface used by the RAG flow (rag/graph.py):

    generate(messages, max_new_tokens) -> {"text", "truncated", "ms"}      the whole answer
    generate_stream(messages, max_new_tokens, stop) -> pieces of text      the same answer, as it is written

Three backends (configs/assistant.yaml, model.backend / KSL_BACKEND):
  hf    Qwen3.8-27B loaded in this process in 4 bits (bitsandbytes nf4), greedy decoding, thinking off. This is how
        every experiment ran and how the chatbot was tested on Ibex (one A100). One answer at a time.
  vllm  a vLLM server (OpenAI-compatible API) holding the same model; faster and answers several people at once.
        Same messages, temperature 0, thinking off. Recommended for the deployed service.
  fake  fixed answers, no model: tests and the widget demo on a laptop.

Libraries: json, threading, time, urllib (built in); torch, transformers, bitsandbytes, peft (hf only).
"""
import json
import os
import re
import threading
import time
import urllib.request


class HFModel:
    def __init__(self, name: str, revision: str = "main", adapter: str = "", max_new_tokens: int = 1024):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
        self.torch, self.max_new_tokens = torch, max_new_tokens
        self.tok = AutoTokenizer.from_pretrained(name, revision=revision)
        bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True,
                                 bnb_4bit_compute_dtype=torch.bfloat16)
        try:                                   # transformers 5 calls it dtype; 4.x called it torch_dtype
            model = AutoModelForCausalLM.from_pretrained(name, quantization_config=bnb, dtype=torch.bfloat16, use_safetensors=True,
                                                         device_map={"": 0}, revision=revision)
        except TypeError:
            model = AutoModelForCausalLM.from_pretrained(name, quantization_config=bnb, torch_dtype=torch.bfloat16, use_safetensors=True,
                                                         device_map={"": 0}, revision=revision)
        if adapter:
            from peft import PeftModel
            model = PeftModel.from_pretrained(model, adapter)
        self.model = model.eval()
        self.description = name + (f" + {adapter}" if adapter else "") + " (4-bit, in process)"

    def _inputs(self, messages):
        prompt = self.tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True,
                                              enable_thinking=False)
        return self.tok(prompt, return_tensors="pt", add_special_tokens=False).to("cuda")

    def generate(self, messages: list, max_new_tokens: int = None) -> dict:
        max_new = max_new_tokens or self.max_new_tokens
        t0 = time.perf_counter()
        ids = self._inputs(messages)
        with self.torch.no_grad():
            g = self.model.generate(**ids, max_new_tokens=max_new, do_sample=False)
        new = g[0][ids["input_ids"].shape[1]:]
        return {"text": self.tok.decode(new, skip_special_tokens=True).strip(),
                "truncated": int(new.shape[0]) >= max_new, "ms": round((time.perf_counter() - t0) * 1000),
                "tokens_in": int(ids["input_ids"].shape[1]), "tokens_out": int(new.shape[0])}

    def generate_stream(self, messages: list, max_new_tokens: int = None, stop=None, usage=None):
        """The same greedy answer, yielded as the model writes it. Setting `stop` (the visitor closed the chat)
        ends the generation early; the GPU work is always finished before this returns."""
        from transformers import StoppingCriteria, StoppingCriteriaList, TextIteratorStreamer
        stop = stop or threading.Event()

        class _Stop(StoppingCriteria):
            def __call__(self, *a, **k):
                return stop.is_set()

        streamer = TextIteratorStreamer(self.tok, skip_prompt=True, skip_special_tokens=True, timeout=600)
        inputs = self._inputs(messages)
        n_in = int(inputs["input_ids"].shape[1])
        kwargs = dict(**inputs, max_new_tokens=max_new_tokens or self.max_new_tokens,
                      do_sample=False, streamer=streamer, stopping_criteria=StoppingCriteriaList([_Stop()]))

        def work():
            with self.torch.no_grad():
                g = self.model.generate(**kwargs)
            if usage is not None:                  # tokens in and out, for the logs (cost)
                usage.update(tokens_in=n_in, tokens_out=int(g.shape[1]) - n_in)

        t = threading.Thread(target=work, daemon=True)
        t.start()
        try:
            for piece in streamer:
                if piece:
                    yield piece
        finally:
            stop.set()
            t.join()


class VLLMModel:
    """A vLLM server started with e.g.  vllm serve Qwen/Qwen3.8-27B --served-model-name qwen3.8-27b"""

    def __init__(self, url: str, model: str, max_new_tokens: int = 1024, timeout: int = 600):
        self.url, self.model, self.max_new_tokens, self.timeout = url.rstrip("/"), model, max_new_tokens, timeout
        self.description = f"{model} (vLLM at {self.url})"

    def _request(self, messages, max_new_tokens, stream):
        body = {"model": self.model, "messages": messages, "temperature": 0,
                "max_tokens": max_new_tokens or self.max_new_tokens, "stream": stream,
                "chat_template_kwargs": {"enable_thinking": False}}
        if stream:                                 # the last piece then carries the token counts
            body["stream_options"] = {"include_usage": True}
        headers = {"Content-Type": "application/json"}
        key = os.environ.get("VLLM_API_KEY", "")      # the vLLM server's key: other users on the node cannot use it
        if key:
            headers["Authorization"] = f"Bearer {key}"
        return urllib.request.Request(self.url + "/chat/completions", data=json.dumps(body).encode(),
                                      headers=headers, method="POST")

    def generate(self, messages: list, max_new_tokens: int = None) -> dict:
        t0 = time.perf_counter()
        with urllib.request.urlopen(self._request(messages, max_new_tokens, False), timeout=self.timeout) as r:
            out = json.loads(r.read())
        choice, used = out["choices"][0], out.get("usage") or {}
        return {"text": (choice["message"].get("content") or "").strip(),
                "truncated": choice.get("finish_reason") == "length", "ms": round((time.perf_counter() - t0) * 1000),
                "tokens_in": used.get("prompt_tokens"), "tokens_out": used.get("completion_tokens")}

    def generate_stream(self, messages: list, max_new_tokens: int = None, stop=None, usage=None):
        with urllib.request.urlopen(self._request(messages, max_new_tokens, True), timeout=self.timeout) as r:
            for raw in r:                      # closing the response stops vLLM's work for this request
                if stop is not None and stop.is_set():
                    return
                line = raw.decode("utf-8").strip()
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    return
                chunk = json.loads(data)
                if chunk.get("usage") and usage is not None:   # the last piece: tokens in and out (cost)
                    usage.update(tokens_in=chunk["usage"].get("prompt_tokens"),
                                 tokens_out=chunk["usage"].get("completion_tokens"))
                piece = (chunk.get("choices") or [{}])[0].get("delta", {}).get("content")
                if piece:
                    yield piece


class FakeModel:
    """No model: fixed answers, to test the service, the flow and the widget without a GPU."""
    description = "fake model (KSL_BACKEND=fake)"

    def generate(self, messages: list, max_new_tokens: int = None) -> dict:
        last = messages[-1]["content"]
        if messages[0]["content"].startswith("A user wrote to the KSL"):   # the contact check (graph.py)
            low = last.lower()
            label = "WRITE" if any(w in low for w in ("write", "draft", "send", "talk")) else "INFO"
            return {"text": label, "truncated": False, "ms": 0, **_fake_tokens(messages, label)}
        if last.startswith("Rewrite"):            # the follow-up rewrite step
            conv = last.split("Conversation:", 1)[-1].rsplit("Last message:", 1)[0].lower()
            msg = last.rsplit("Last message:", 1)[-1].strip()
            low = msg.lower().strip(" .!?")
            if low in ("no", "nope", "that's all", "nothing else") and "ended with the question" in last:
                return {"text": "DONE", "truncated": False, "ms": 0, **_fake_tokens(messages, "DONE")}
            if low in ("no", "yes", "hmm", "i am stuck", "help", "hi"):            # stands in for the model's judgment
                return {"text": "NONE", "truncated": False, "ms": 0, **_fake_tokens(messages, "NONE")}
            if low.startswith("thank"):
                return {"text": "THANKS", "truncated": False, "ms": 0, **_fake_tokens(messages, "THANKS")}
            if low.startswith("what can you") or low.startswith("what else can you"):
                return {"text": "CAPABILITIES", "truncated": False, "ms": 0, **_fake_tokens(messages, "CAPABILITIES")}
            if "email" in low:
                return {"text": "EMAIL", "truncated": False, "ms": 0, **_fake_tokens(messages, "EMAIL")}
            if "book a room" in low or "pizza" in low:
                return {"text": "OFFTOPIC", "truncated": False, "ms": 0, **_fake_tokens(messages, "OFFTOPIC")}
            if "not what i meant" in low:
                return {"text": "NOTMEANT", "truncated": False, "ms": 0, **_fake_tokens(messages, "NOTMEANT")}
            if "shaheen" in conv and "shaheen" not in msg.lower():
                msg += " on Shaheen III"
            return {"text": msg, "truncated": False, "ms": 0, **_fake_tokens(messages, msg)}
        q = last.split("\n", 1)[0].lower()
        if "pizza" in q or "weather" in q or "bike" in q:
            a = ("This isn't covered in the KSL documentation. Please contact help@hpc.kaust.edu.sa "
                 "and the team can help.")
        elif "miniconda" in q and "shaheen" not in q:
            a = ("On Ibex: install it under `/ibex/user/$USER`.\n\nOn Shaheen III: install it in `$MY_SW`.\n\n"
                 "Sources: [Filesystems on Ibex](https://docs.hpc.kaust.edu.sa/systems/ibex/filesystem.html), "
                 "[Using conda on Shaheen III](https://docs.hpc.kaust.edu.sa/soft_env/prog_env/"
                 "python_package_management/conda/shaheen3.html)")
        elif "shaheen" in q:
            a = ("On Shaheen III, install it in `$MY_SW`.\n\nSource: [Using conda on Shaheen III]"
                 "(https://docs.hpc.kaust.edu.sa/soft_env/prog_env/python_package_management/conda/shaheen3.html)")
        else:
            a = ("On Ibex, run `scancel <job_id>`.\n\nSource: [Common commands]"
                 "(https://docs.hpc.kaust.edu.sa/soft_env/job_schd/slurm/commands.html)")
        return {"text": a, "truncated": False, "ms": 0, **_fake_tokens(messages, a)}

    def generate_stream(self, messages: list, max_new_tokens: int = None, stop=None, usage=None):
        delay = float(os.environ.get("KSL_FAKE_DELAY", "0"))      # >0 in the demo, to see the streaming
        out = self.generate(messages)
        if usage is not None:
            usage.update(tokens_in=out.get("tokens_in"), tokens_out=out.get("tokens_out"))
        for piece in re.findall(r"\S+\s*", out["text"]):
            if stop is not None and stop.is_set():
                return
            if delay:
                time.sleep(delay)
            yield piece


def _fake_tokens(messages, text) -> dict:
    """The fake model has no tokenizer: words stand in for tokens (only so the fields exist in tests)."""
    return {"tokens_in": sum(len(str(m.get("content", "")).split()) for m in messages),
            "tokens_out": len(text.split())}


def load_model(s):
    if s.backend == "fake":
        return FakeModel()
    if s.backend == "vllm":
        return VLLMModel(s.vllm_url, s.vllm_model, s.max_new_tokens)
    return HFModel(s.model, s.model_revision, s.adapter, s.max_new_tokens)
