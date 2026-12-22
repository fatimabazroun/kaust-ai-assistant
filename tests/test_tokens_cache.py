"""Tokens per answer (for the logs and the cost) and the cache of repeated first questions."""
import io
import json

from ksl_assistant.llm import models


class _Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_vllm_reports_tokens_streamed_and_not(monkeypatch):
    stream = b"".join(b"data: " + json.dumps(c).encode() + b"\n\n" for c in [
        {"choices": [{"delta": {"content": "On Ibex, "}}]},
        {"choices": [{"delta": {"content": "run sbatch."}}]},
        {"choices": [], "usage": {"prompt_tokens": 4100, "completion_tokens": 12}},   # the last piece
    ]) + b"data: [DONE]\n\n"
    sent = {}

    def fake_urlopen(req, timeout=0):
        sent["body"] = json.loads(req.data)
        if sent["body"]["stream"]:
            return _Resp(stream)
        return _Resp(json.dumps({"choices": [{"message": {"content": "x"}, "finish_reason": "stop"}],
                                 "usage": {"prompt_tokens": 300, "completion_tokens": 2}}).encode())
    monkeypatch.setattr(models.urllib.request, "urlopen", fake_urlopen)
    m = models.VLLMModel("http://x/v1", "qwen")
    usage = {}
    assert "".join(m.generate_stream([{"role": "user", "content": "q"}], usage=usage)) == "On Ibex, run sbatch."
    assert sent["body"]["stream_options"] == {"include_usage": True}
    assert usage == {"tokens_in": 4100, "tokens_out": 12}
    out = m.generate([{"role": "user", "content": "q"}])
    assert (out["tokens_in"], out["tokens_out"]) == (300, 2)


def test_tokens_reach_the_answer(monkeypatch):
    from ksl_assistant.rag import graph
    from ksl_assistant.rag.assistant import FakeAssistant
    run = graph.build_graph(FakeAssistant())
    out = run("How do I cancel a job on Ibex?", [])
    assert out["timing"]["tokens_in"] > 0 and out["timing"]["tokens_out"] > 0     # understand step + answer
    done = [v for k, v in run.stream("How do I cancel a job on Ibex?", []) if k == "done"][0]
    assert done["timing"]["tokens_in"] > 0 and done["timing"]["tokens_out"] > 0


def test_cache_key_ignores_case_spaces_and_punctuation():
    from ksl_assistant.api.answer_cache import key
    assert key("How do I cancel a job on Ibex?") == key("  how do i CANCEL a job on ibex ") == \
        "how do i cancel a job on ibex"
    assert key("where is /ibex/user/$USER?") == "where is /ibex/user/$user"
    assert key("How do I cancel a job on Ibex?") != key("How do I cancel a job on Shaheen?")


def test_cache_expiry_size_and_docs_update(tmp_path, monkeypatch):
    import time as _t
    from ksl_assistant.api import answer_cache as ac
    marker = tmp_path / "docs_updated"
    c = ac.AnswerCache(size=2, days=1, marker=marker)
    c.put("a", {"answer": "A"})
    c.put("b", {"answer": "B"})
    got = c.get("a")
    assert got == {"answer": "A"}
    got["answer"] = "changed"                              # a copy: the cached one is not touched
    assert c.get("a") == {"answer": "A"}
    c.put("c", {"answer": "C"})                            # over the size: the least recently used ("b") goes
    assert c.get("b") is None and c.get("a") is not None
    now = _t.time()
    monkeypatch.setattr(ac.time, "time", lambda: now + 2 * 86400)
    assert c.get("a") is None                              # older than a day
    monkeypatch.setattr(ac.time, "time", lambda: now)
    c.put("a", {"answer": "A"})
    _t.sleep(0.01)
    ac.mark_docs_updated(tmp_path / "faq.json")            # the update job: everything cached is out of date
    import os
    os.utime(marker, (now + 5, now + 5))
    assert c.get("a") is None and len(c) == 0
    assert ac.worth_keeping({}, "answer", []) and not ac.worth_keeping({}, "clarify", [])
    assert not ac.worth_keeping({}, "answer", ["injection_like"]) and not ac.worth_keeping({"truncated": True}, "answer", [])


def test_repeated_first_question_is_answered_from_the_cache():
    from fastapi.testclient import TestClient
    from ksl_assistant.api import app as api
    api._recent.clear()                                              # the rate limit, used up by earlier tests
    with TestClient(api.app) as c:
        first = c.post("/chat", json={"message": "How do I cancel a job on Ibex?"}).json()
        assert first["kind"] == "answer" and len(api.cache) == 1
        calls = {"n": 0}
        real = api.state["run"]

        def counting(*a, **k):
            calls["n"] += 1
            return real(*a, **k)
        api.state["run"] = counting
        try:
            again = c.post("/chat", json={"message": "how do i cancel a job on ibex"}).json()
            assert calls["n"] == 0                                   # no search, no model
            assert again["reply"] == first["reply"] and again["sources"] == first["sources"]
            assert again["request_id"] and again["request_id"] != first["request_id"]   # its own ID for feedback
            # a follow-up is never taken from the cache
            hist = [{"role": "user", "content": "How do I cancel a job on Ibex?"},
                    {"role": "assistant", "content": first["reply"], "sig": first["sig"]}]
            c.post("/chat", json={"message": "How do I cancel a job on Ibex?", "history": hist})
            assert calls["n"] == 1
            # streamed: the cached answer arrives as one "done" event
            body = c.post("/chat/stream", json={"message": "How do I cancel a job on Ibex?"}).text
            assert "event: done" in body and "event: delta" not in body and calls["n"] == 1
        finally:
            api.state["run"] = real


def test_the_app_starts_without_the_mcp_package(monkeypatch):
    import builtins

    from fastapi.testclient import TestClient

    from ksl_assistant.api import app as api
    real_import = builtins.__import__

    def no_mcp(name, *a, **k):
        if name == "mcp" or name.startswith("mcp."):
            raise ModuleNotFoundError("No module named 'mcp'")
        return real_import(name, *a, **k)
    monkeypatch.setattr(builtins, "__import__", no_mcp)
    with TestClient(api.app) as c:
        assert c.get("/health").json()["status"] == "ok"
        assert c.post("/mcp", json={}).status_code in (404, 405)     # /mcp is simply off


def test_contact_questions_get_the_form_or_the_answer():
    """On KSL's Contact us page: 'send a message for me' opens the email form, 'what is the address' answers."""
    from ksl_assistant.rag import graph
    from ksl_assistant.rag.assistant import FakeAssistant
    run = graph.build_graph(FakeAssistant())
    out = run("please help me send a message to the Ibex support team", [])
    assert out.get("intent") == "email"
    done = [v for k, v in run.stream("please help me send a message to the Ibex support team", []) if k == "done"][0]
    assert done.get("intent") == "email"
    info = run("what is the helpdesk contact address for Ibex?", [])
    assert info.get("intent") != "email" and info["answer"]
