"""Tests for the web service with the fake engine (no GPU). Run: python -m pytest -q"""
import os

os.environ["KSL_FAKE_ENGINE"] = "1"
os.environ["KSL_RATE_LIMIT_PER_MIN"] = "5"
os.environ["KSL_LOG_DIR"] = "/tmp/ksl_chatbot_test_logs"

from fastapi.testclient import TestClient  # noqa: E402

from ksl_assistant.api import app as api  # noqa: E402


def client():
    api._recent.clear()
    return TestClient(api.app)


def test_health():
    with client() as c:
        r = c.get("/health")
        assert r.status_code == 200 and r.json()["status"] == "ok"


def test_chat_first_reply():
    with client() as c:
        r = c.post("/chat", json={"message": "how do i cancel a job?"})
        assert r.status_code == 200
        j = r.json()
        assert j["reply"].startswith("Hi! On Ibex") and j["system"] == "Ibex" and j["kind"] == "answer"
        assert j["sources"][0]["url"].startswith("https://docs.hpc.kaust.edu.sa")


def test_chat_later_reply_both_systems():
    with client() as c:
        hist = [{"role": "user", "content": "hi"},
                {"role": "assistant", "content": "Hi! ...", "sig": api.signer.sign("Hi! ...")}]
        j = c.post("/chat", json={"message": "where to install miniconda", "history": hist}).json()
        assert not j["reply"].startswith("Hi!") and j["system"] == "both"


def test_refusal():
    with client() as c:
        j = c.post("/chat", json={"message": "best pizza on campus?"}).json()
        # nothing related in the docs: the short reply, no email help
        assert j["kind"] == "refusal" and j["email_tips"] == [] and "Anything else" in j["reply"]


def test_not_a_question_is_never_answered():
    with client() as c:
        for m in ("i am stuck", "no", "hi"):
            j = c.post("/chat", json={"message": m}).json()
            assert j["kind"] == "clarify" and j["reply"] == "How can I help you?" and j["sources"] == [], m
        j = c.post("/chat", json={"message": "no, that's not what I meant"}).json()
        assert j["reply"] == "Sorry about that. What did you mean?"
    with client() as c:
        j = c.post("/chat", json={"message": "thanks"}).json()
        assert j["reply"].startswith("You're welcome")
        # "yes" right after the app asked "Anything else you need help with?"
        hist = [{"role": "user", "content": "thanks"}, {"role": "assistant", "content": j["reply"], "sig": j["sig"]}]
        j2 = c.post("/chat", json={"message": "yes", "history": hist}).json()
        assert j2["reply"] == "What do you need help with?"
        assert c.get("/widget/ksl-chat.js").headers["cache-control"] == "no-cache"
        j3 = c.post("/chat", json={"message": "mmm i need to book a room"}).json()
        assert j3["kind"] == "refusal" and j3["email_tips"] == [] and j3["reply"].startswith("This isn't covered")
        # streaming: the same short reply, no answer text streamed
        r = c.post("/chat/stream", json={"message": "no"})
        assert "How can I help you?" in r.text and "delta" not in r.text


def test_validation():
    with client() as c:
        assert c.post("/chat", json={"message": ""}).status_code == 422
        assert c.post("/chat", json={"message": "x" * 3000}).status_code == 422
        assert c.post("/chat", json={"message": "q", "history": [{"role": "bot", "content": "x"}]}).status_code == 422


def test_rate_limit():
    with client() as c:
        codes = [c.post("/chat", json={"message": "cancel job"}).status_code for _ in range(7)]
        assert codes[:5] == [200] * 5 and codes[5] == 429


def test_log_written():
    with client() as c:
        c.post("/chat", json={"message": "cancel job"})
    files = os.listdir("/tmp/ksl_chatbot_test_logs")
    assert any(f.startswith("chat_") for f in files)


def test_cors_docs_site_only():
    with client() as c:
        ok = c.options("/chat", headers={"Origin": "https://docs.hpc.kaust.edu.sa",
                                         "Access-Control-Request-Method": "POST"})
        bad = c.options("/chat", headers={"Origin": "https://evil.example.com",
                                          "Access-Control-Request-Method": "POST"})
        assert ok.headers.get("access-control-allow-origin") == "https://docs.hpc.kaust.edu.sa"
        assert "access-control-allow-origin" not in bad.headers


def test_follow_up_is_rewritten_with_the_system():
    with client() as c:
        reply = "Hi! On Shaheen III, install it in `$MY_SW`.\n\nStill stuck? Contact help@hpc.kaust.edu.sa"
        hist = [{"role": "user", "content": "where to install miniconda on shaheen?"},
                {"role": "assistant", "content": reply, "sig": api.signer.sign(reply)}]
        j = c.post("/chat", json={"message": "and where do the environments go", "history": hist}).json()
        assert j["question"] == "and where do the environments go on Shaheen III"
        assert j["system"] == "Shaheen III" and not j["reply"].startswith("Hi!")


def test_first_message_is_not_rewritten():
    with client() as c:
        j = c.post("/chat", json={"message": "how do i cancel a job?"}).json()
        assert j["question"] == "how do i cancel a job?"


def test_widget_turns_off_the_greeting():
    with client() as c:
        j = c.post("/chat", json={"message": "how do i cancel a job?", "greet": False}).json()
        assert j["reply"].startswith("On Ibex")


def test_widget_files_are_served():
    with client() as c:
        assert c.get("/widget/ksl-chat.js").status_code == 200
        assert "KSLChat.init" in c.get("/widget/demo.html").text


def test_feedback_only_for_real_answers_once():
    with client() as c:
        j = c.post("/chat", json={"message": "how do I cancel a slurm job?"}).json()
        rid = j["request_id"]
        assert rid
        assert c.post("/feedback", json={"request_id": rid, "rating": "down", "comment": "wrong system"}).json()["ok"]
        assert c.post("/feedback", json={"request_id": rid, "rating": "up"}).status_code == 404       # once only
        assert c.post("/feedback", json={"request_id": "madeup123", "rating": "up"}).status_code == 404
        assert c.post("/chat", json={"message": "hi"}).json()["request_id"] == ""                       # not rateable


def test_capabilities_reply():
    with client() as c:
        j = c.post("/chat", json={"message": "what can you help me with?"}).json()
        assert j["kind"] == "clarify" and "**Running jobs:**" in j["reply"] and "Popular tab" in j["reply"]
        assert j["sources"] == [] and j["request_id"] == ""


def test_no_after_anything_else_closes_politely():
    with client() as c:
        j = c.post("/chat", json={"message": "thanks"}).json()            # "You're welcome. Anything else …?"
        hist = [{"role": "user", "content": "thanks"}, {"role": "assistant", "content": j["reply"], "sig": j["sig"]}]
        no = c.post("/chat", json={"message": "no", "history": hist}).json()
        assert no["reply"].startswith("Alright, glad I could help") and no["kind"] == "clarify"
        yes = c.post("/chat", json={"message": "yes", "history": hist}).json()
        assert yes["reply"] == "What do you need help with?"
        first = c.post("/chat", json={"message": "no"}).json()          # "no" with nothing asked before
        assert first["reply"] == "How can I help you?"
