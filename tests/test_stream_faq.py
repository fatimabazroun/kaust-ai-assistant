"""Streaming, source cards, "Popular this month" and the monthly draft (fake engine, no GPU).
Run: python -m pytest -q"""
import datetime
import json
import os

os.environ["KSL_FAKE_ENGINE"] = "1"
os.environ.setdefault("KSL_RATE_LIMIT_PER_MIN", "5")
os.environ.setdefault("KSL_LOG_DIR", "/tmp/ksl_chatbot_test_logs")

from fastapi.testclient import TestClient  # noqa: E402

from ksl_assistant.api import app as api  # noqa: E402
from ksl_assistant.api.faq import load_faq  # noqa: E402

from ksl_assistant.insights import popular_questions as make_faq  # noqa: E402


def client():
    api._recent.clear()
    return TestClient(api.app)


def events(text):
    out = []
    for block in text.split("\n\n"):
        if not block.strip():
            continue
        name = block.split("\n")[0].split(":", 1)[1].strip()
        data = json.loads(block.split("data:", 1)[1])
        out.append((name, data))
    return out


def test_stream_gives_same_answer_as_chat():
    with client() as c:
        ev = events(c.post("/chat/stream", json={"message": "where should I install miniconda?"}).text)
        once = c.post("/chat", json={"message": "where should I install miniconda?"}).json()
    names = [n for n, _ in ev]
    assert names[0] == "stage" and names[-1] == "done" and names.count("delta") > 5
    final = ev[-1][1]
    assert final["reply"] == once["reply"] and final["sig"] == once["sig"]
    assert "".join(d["text"] for n, d in ev if n == "delta").strip() in final["reply"]


def test_source_cards_have_titles_and_sections():
    with client() as c:
        r = c.post("/chat", json={"message": "where should I install miniconda?"}).json()
    assert r["sources"][0] == {"title": "Filesystems on Ibex", "section": "User storage", "system": "Ibex",
                               "url": "https://docs.hpc.kaust.edu.sa/systems/ibex/filesystem.html"}


def test_stream_checks_still_apply(monkeypatch):
    """The final streamed reply goes through the same leak check as /chat."""
    monkeypatch.setattr(api, "leaks_prompt", lambda answer, prompt: True)
    with client() as c:
        ev = events(c.post("/chat/stream", json={"message": "how do i cancel a slurm job?"}).text)
    assert ev[-1][0] == "done" and ev[-1][1]["kind"] == "refusal"


def test_stream_busy_gives_error_event(monkeypatch):
    monkeypatch.setitem(api._queue, "waiting", api.settings.max_waiting)
    with client() as c:
        ev = events(c.post("/chat/stream", json={"message": "how do i cancel a slurm job?"}).text)
    assert ev == [("error", {"detail": "The assistant is busy right now. Please try again in a minute."})]


def test_faq_only_when_approved(tmp_path):
    f = tmp_path / "faq.json"
    assert load_faq(f) == {"month": "", "questions": []}
    f.write_text(json.dumps({"month": "2027-01", "approved": False, "questions": ["How do I request a GPU?"]}))
    assert load_faq(f)["questions"] == []
    f.write_text(json.dumps({"month": "2027-01", "approved": True,
                             "questions": ["How do I request a GPU?", "how do i request a gpu?", "x" * 500, 7,
                                           "line\none\x07"] + [f"q{i}?" for i in range(20)]}))
    out = load_faq(f)
    assert out["questions"][:3] == ["How do I request a GPU?", "x" * 200, "line one"]
    assert len(out["questions"]) == 8


def test_faq_endpoint(monkeypatch, tmp_path):
    f = tmp_path / "faq.json"
    f.write_text(json.dumps({"month": "2027-01", "approved": True, "questions": ["How do I cancel a job?"]}))
    monkeypatch.setattr(api.settings, "faq_file", f)
    with client() as c:
        assert c.get("/faq").json() == {"month": "2027-01", "questions": ["How do I cancel a job?"]}


def test_monthly_draft(tmp_path):
    rows = ([{"kind": "answer", "search_question": "How do I request a GPU on Ibex?", "flags": []}] * 3 +
            [{"kind": "answer", "search_question": "how do I request GPU on Ibex", "flags": []}] +
            [{"kind": "answer", "search_question": "Where do I install Miniconda on Shaheen III?", "flags": []}] * 2 +
            [{"kind": "refusal", "search_question": "Where can I buy a bike?", "flags": []}] * 5 +
            [{"kind": "answer", "search_question": "secret question", "flags": ["prompt_leak"]}] * 5 +
            [{"kind": "answer", "search_question": "How do I use Lustre striping?", "flags": []}])
    (tmp_path / "chat_2027-01-05.jsonl").write_text("\n".join(json.dumps(r) for r in rows))
    (tmp_path / "chat_2027-02-01.jsonl").write_text(json.dumps(rows[0]))      # another month: not read
    qs = make_faq.read_questions(tmp_path, "2027-01")
    assert len(qs) == 7
    d = make_faq.make_draft(qs, "2027-01", method="words")
    assert d["approved"] is False
    assert d["questions"] == ["How do I request a GPU on Ibex?", "Where do I install Miniconda on Shaheen III?"]
    assert d["details"][0]["asked"] == 4
    assert make_faq.last_month(datetime.date(2027, 1, 15)) == "2026-12"
