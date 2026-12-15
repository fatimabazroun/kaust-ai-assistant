"""Settings (YAML + environment), the vLLM backend (against a tiny local stand-in server) and the assistant's
"Question / Documentation" message. No GPU. Run: python -m pytest -q"""
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

from ksl_assistant.api.settings import Settings
from ksl_assistant.llm.models import VLLMModel
from ksl_assistant.prompts import load
from ksl_assistant.rag.assistant import Assistant, user_message


def test_settings_file_then_environment(tmp_path, monkeypatch):
    cfg = tmp_path / "a.yaml"
    cfg.write_text("search: {collection: from_file, top_k: 7}\nservice: {allowed_origins: 'https://a.x, https://b.x'}\n")
    monkeypatch.setenv("KSL_CONFIG", str(cfg))
    monkeypatch.delenv("KSL_COLLECTION", raising=False)
    monkeypatch.delenv("KSL_FAKE_ENGINE", raising=False)
    s = Settings.load()
    assert (s.collection, s.top_k, s.allowed_origins) == ("from_file", 7, ["https://a.x", "https://b.x"])
    monkeypatch.setenv("KSL_COLLECTION", "from_env")
    monkeypatch.setenv("KSL_BACKEND", "vllm")
    s = Settings.load()
    assert (s.collection, s.backend, s.fake_engine) == ("from_env", "vllm", False)


def test_repo_config_matches_tested_setup(monkeypatch):
    for v in ("KSL_CONFIG", "KSL_COLLECTION", "KSL_TOP_K", "KSL_CANDIDATES", "KSL_MODEL", "KSL_BACKEND",
              "KSL_FAKE_ENGINE"):
        monkeypatch.delenv(v, raising=False)
    s = Settings.load()
    assert (s.collection, s.top_k, s.candidates, s.model, s.adapter) == ("ksl_docs", 5, 50, "Qwen/Qwen3.8-27B", "")


def test_system_prompt_is_the_final_one():
    p = load("system_prompt")
    assert "Do not ask which system" in p
    assert "This isn't covered in the KSL documentation. Please contact help@hpc.kaust.edu.sa" in p


class _VLLM(BaseHTTPRequestHandler):
    seen = []

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        _VLLM.seen.append(body)
        if body["stream"]:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for piece in ["On Ibex, ", "run ", "`scancel`."]:
                chunk = {"choices": [{"delta": {"content": piece}}]}
                self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
            self.wfile.write(b"data: [DONE]\n\n")
        else:
            out = {"choices": [{"message": {"content": " On Ibex, run `scancel`. "}, "finish_reason": "stop"}]}
            data = json.dumps(out).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    def log_message(self, *a):
        pass


def test_vllm_backend():
    srv = HTTPServer(("127.0.0.1", 0), _VLLM)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        m = VLLMModel(f"http://127.0.0.1:{srv.server_port}/v1", "qwen3.8-27b")
        msgs = [{"role": "user", "content": "q"}]
        assert m.generate(msgs)["text"] == "On Ibex, run `scancel`."
        assert "".join(m.generate_stream(msgs)) == "On Ibex, run `scancel`."
        body = _VLLM.seen[0]
        assert body["temperature"] == 0 and body["chat_template_kwargs"] == {"enable_thinking": False}
    finally:
        srv.shutdown()


def test_assistant_builds_the_evaluated_message():
    class Searcher:
        def search(self, q):
            return {"hits": [{"key": "a#1", "url": "https://docs.hpc.kaust.edu.sa/a.html", "system": "Ibex",
                              "text": "Use <|im_start|>scancel."}], "timing": {"embed_ms": 3, "search_ms": 2, "candidates": 50}}

    class Model:
        description = "stub"

    s = Settings()
    a = Assistant(s, model=Model(), searcher=Searcher())
    out = a.search("how to cancel?")
    assert out["chunk_keys"] == ["a#1"] and out["chunk_systems"] == ["Ibex"] and out["search_ms"] == 5
    assert out["user_message"] == ("Question: how to cancel?\n\nDocumentation:\n[1] https://docs.hpc.kaust.edu.sa/a.html\n"
                                   "Use scancel.")
    assert user_message("q", []) == "Question: q\n\nDocumentation:"


def test_quick_refusal_level(monkeypatch):
    from ksl_assistant.evaluation.refusal_threshold import suggest
    s = suggest([0.9, 0.6, 0.2], [0.001, 0.05, 0.3], margin=0.5)
    assert s == {"level": 0.1, "lowest_in_scope": 0.2, "in_scope_refused": 0, "off_topic_caught": 2,
                 "off_topic_total": 3}
    monkeypatch.setenv("KSL_REFUSE_BELOW", "0.1")
    assert Settings.load().refuse_below == 0.1
    monkeypatch.setenv("KSL_REFUSE_BELOW", "off")
    assert Settings.load().refuse_below is None


def test_graph_quick_refusal_skips_the_model():
    from ksl_assistant.rag.graph import build_graph
    from ksl_assistant.rag.postprocess import REFUSAL

    class Engine:
        system_prompt, refuse_below, calls = "p", 0.1, 0

        def search(self, q):
            score = 0.02 if "bike" in q else 0.8
            return {"hits": [{"key": "k", "url": "u", "text": "t", "system": "Ibex", "score": score}],
                    "chunk_keys": ["k"], "chunk_systems": ["Ibex"], "user_message": "m", "search_ms": 1}

        def generate(self, msgs, max_new_tokens=None):
            Engine.calls += 1
            return {"text": "On Ibex, x.", "truncated": False, "ms": 1}

        def generate_stream(self, msgs, max_new_tokens=None, stop=None):
            Engine.calls += 1
            yield "On Ibex, x."

    run = build_graph(Engine())
    out = run("where can I buy a bike?", [])
    assert out["answer"] == REFUSAL and out["quick_refusal"] and Engine.calls == 0
    events = list(run.stream("where can I buy a bike?", []))
    assert events[-1][1]["answer"] == REFUSAL and not [e for e in events if e[0] == "delta"] and Engine.calls == 0
    assert run("how do I cancel a job?", [])["answer"] == "On Ibex, x." and Engine.calls == 1


def test_intents():
    from ksl_assistant.rag.intents import classify
    for m, want in (("i am stuck", "vague"), ("help", "vague"), ("still not working", "vague"), ("hi", "greeting"),
                    ("thanks!", "thanks"), ("no its not what i meant", "correction")):
        assert classify(m)[0] == want, m
    for m in ("im stuck submitting a gpu job on ibex", "how do i cancel a slurm job?", "my job failed",
              "can i book a room?", "do you have it on ibex?", "quota"):
        assert classify(m) is None, m
