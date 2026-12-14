"""Tests for the parts the app adds around the model's answer. Run: python -m pytest -q"""
from ksl_assistant.rag.postprocess import REFUSAL, answer_kind, answer_system, finish, sources

IBEX = "On Ibex, run `scancel <job_id>`.\n\nSource: [Common commands](https://docs.hpc.kaust.edu.sa/a.html)"
BOTH = ("On Ibex: use `batch`.\n\nOn Shaheen III: use `ppn`.\n\n"
        "Sources: [Jupyter](https://docs.hpc.kaust.edu.sa/j.html), [Pre/Post](https://docs.hpc.kaust.edu.sa/p.html)")
PARTIAL = ("Shaheen III has 4,608 CPU nodes. The documentation available here doesn't cover its workloads.\n\n"
           "Source: [Shaheen III](https://docs.hpc.kaust.edu.sa/s.html)")


def test_kinds():
    assert answer_kind(REFUSAL) == "refusal"
    assert answer_kind(PARTIAL) == "partial"
    assert answer_kind(IBEX) == "answer"


def test_system():
    assert answer_system(IBEX) == "Ibex"
    assert answer_system(BOTH) == "both"
    assert answer_system(PARTIAL) == "Shaheen III"
    assert answer_system("Run `squeue`.", ["Ibex"]) == "Ibex"
    assert answer_system("Run `squeue`.", []) == "general"


def test_sources():
    assert sources(BOTH) == [{"title": "Jupyter", "url": "https://docs.hpc.kaust.edu.sa/j.html"},
                             {"title": "Pre/Post", "url": "https://docs.hpc.kaust.edu.sa/p.html"}]
    assert sources("No source line") == []


def test_first_reply_and_helpdesk():
    r = finish(IBEX, first_reply=True)
    assert r["reply"].startswith("Hi! On Ibex")
    assert r["reply"].endswith("Still stuck? Contact ibex@hpc.kaust.edu.sa")
    assert r["email_tips"] == []
    r2 = finish(IBEX, first_reply=False)
    assert r2["reply"].startswith("On Ibex")


def test_both_systems_helpdesk():
    r = finish(BOTH, first_reply=False)
    assert "ibex@hpc.kaust.edu.sa (Ibex) or help@hpc.kaust.edu.sa (Shaheen III)" in r["reply"]


def test_refusal_has_tips_and_no_extra_line():
    r = finish(REFUSAL, first_reply=False)
    assert "Still stuck?" not in r["reply"]
    assert r["kind"] == "refusal" and len(r["email_tips"]) == 5


def test_partial_has_tips():
    r = finish(PARTIAL, first_reply=False)
    assert r["kind"] == "partial" and "help@hpc.kaust.edu.sa" in r["reply"] and r["email_tips"]


def test_code_block_first():
    r = finish("```\nsqueue\n```", first_reply=True)
    assert r["reply"].startswith("Hi!\n\n```")


def test_strip_app_parts_round_trip():
    from ksl_assistant.rag.postprocess import strip_app_parts
    for answer, first in ((IBEX, True), (BOTH, False), (PARTIAL, True), (REFUSAL, False)):
        assert strip_app_parts(finish(answer, first)["reply"]) == answer.strip()


def test_sources_one_link_per_line():
    a = ("On Ibex: x.\n\nSources:\n[A](https://docs.hpc.kaust.edu.sa/a.html)\n[B](https://docs.hpc.kaust.edu.sa/b.html)"
         "\n[C](https://docs.hpc.kaust.edu.sa/c.html)")
    assert [s["title"] for s in sources(a)] == ["A", "B", "C"]


def test_question_naming_one_system_decides():
    a = "On Ibex, use ginfo. Shaheen III is not covered here."
    assert answer_system(a, question="How do I request a GPU on Ibex?") == "Ibex"
    assert answer_system(a, question="how do I request a GPU?") == "both"


def test_refusal_is_general():
    assert finish(REFUSAL, False, ["Ibex"])["system"] == "general"
