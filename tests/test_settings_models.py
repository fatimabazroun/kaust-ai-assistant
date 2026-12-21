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
            if msgs[-1]["content"].startswith("Rewrite"):      # the understand step: a question, kept as it is
                return {"text": msgs[-1]["content"].rsplit("Last message:", 1)[-1].strip(), "truncated": False,
                        "ms": 1}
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



def test_answers_run_in_parallel_but_search_one_at_a_time():
    import threading, time
    from ksl_assistant.rag.graph import build_graph

    class Engine:
        system_prompt, refuse_below = "s", None
        search_lock, gen_slots = threading.Lock(), threading.BoundedSemaphore(4)
        searching = 0; max_searching = 0

        def search(self, q):
            Engine.searching += 1
            Engine.max_searching = max(Engine.max_searching, Engine.searching)
            time.sleep(0.02)
            Engine.searching -= 1
            return {"hits": [{"key": "k", "score": 1.0}], "chunk_keys": ["k"], "chunk_systems": ["Ibex"],
                    "user_message": q, "search_ms": 20}

        def generate(self, msgs, max_new_tokens=None):
            time.sleep(0.3)
            return {"text": "On Ibex, x.", "truncated": False, "ms": 300}

    run = build_graph(Engine())
    t0 = time.perf_counter()
    threads = [threading.Thread(target=run, args=(f"how do I submit job number {i} on ibex please", [], False))
               for i in range(4)]
    [t.start() for t in threads]; [t.join() for t in threads]
    assert time.perf_counter() - t0 < 0.9                  # 4 answers of 0.3 s at once, not 1.2 s one by one
    assert Engine.max_searching == 1                       # the search never ran twice at the same time


def test_stream_says_waiting_when_all_slots_are_busy():
    import threading
    from ksl_assistant.rag.graph import build_graph

    class Engine:
        system_prompt, refuse_below = "s", None
        search_lock, gen_slots = threading.Lock(), threading.BoundedSemaphore(1)

        def search(self, q):
            return {"hits": [{"key": "k", "score": 1.0}], "chunk_keys": ["k"], "chunk_systems": ["Ibex"],
                    "user_message": q, "search_ms": 1}

        def generate_stream(self, msgs, max_new_tokens=None, stop=None):
            yield "On Ibex, x."

    eng = Engine()
    run = build_graph(eng)
    eng.gen_slots.acquire()                                  # another visitor is being answered
    threading.Timer(0.6, eng.gen_slots.release).start()      # ... and finishes
    stages = [v for k, v in run.stream("how do I submit a job on ibex please tell me", []) if k == "stage"]
    assert stages == ["searching", "answering", "waiting", "answering"]


def test_stream_says_waiting_when_the_search_is_busy(monkeypatch):
    import threading
    from ksl_assistant.rag import graph
    monkeypatch.setattr(graph, "SEARCH_GRACE_S", 0.1)

    class Engine:
        system_prompt, refuse_below = "s", None
        search_lock, gen_slots = threading.Lock(), threading.BoundedSemaphore(1)

        def search(self, q):
            return {"hits": [{"key": "k", "score": 1.0}], "chunk_keys": ["k"], "chunk_systems": ["Ibex"],
                    "user_message": q, "search_ms": 1}

        def generate_stream(self, msgs, max_new_tokens=None, stop=None):
            yield "On Ibex, x."

    eng = Engine()
    run = graph.build_graph(eng)
    eng.search_lock.acquire()                                # many searches ahead of this one
    threading.Timer(0.4, eng.search_lock.release).start()
    stages = [v for k, v in run.stream("how do I submit a job on ibex please tell me", []) if k == "stage"]
    assert stages == ["searching", "waiting", "searching", "answering"]
    assert eng.search_lock.acquire(blocking=False)           # released again after the search
