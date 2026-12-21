"""The benchmark harness without models or judges: question loading, the answer-row format the judges read, the
refusal shortcut and the report. Run: python -m pytest -q"""
import json

from ksl_assistant.api.settings import Settings
from ksl_assistant.evaluation.benchmark import refusals, report
from ksl_assistant.evaluation.benchmark.answer import answer_row, load_questions
from ksl_assistant.rag.postprocess import REFUSAL


def test_questions():
    qs = load_questions()
    assert len(qs) == 200 and sum(not q["answerable"] for q in qs) == 16


def test_answer_row_has_what_the_judges_read():
    q = {"question_id": "P1_Q1", "persona": "P1_Junior_Staff", "question": "q?", "answerable": True}
    state = {"answer": " On Ibex, x. ", "truncated": False, "timing": {"search_ms": 900, "generation_ms": 5000},
             "search": {"hits": [{"key": "a#1", "text": "chunk text", "score": 0.9}]}}
    r = answer_row(q, state, 6.2, Settings(), "run1")
    for key in ("question_id", "question_type", "answerable", "model", "reasoning", "k", "answer", "status",
                "contexts", "chunk_ids"):
        assert key in r
    assert r["answer"] == "On Ibex, x." and r["contexts"] == ["chunk text"] and r["end_to_end_ms"] == 6200
    assert r["status"] == "ok" and not r["exact_fallback"]


def test_exact_refusal_needs_no_judge():
    row = {"question_id": "x", "question_type": "P1", "answerable": False, "model": "m", "reasoning": "disabled",
           "k": 0, "status": "ok", "question": "bike?", "answer": REFUSAL}
    out = refusals.check(row, "rules", "system")
    assert out["refused"] is True and out["refusal_method"] == "exact_fallback"


def _write(path, rows):
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n")


def test_report(tmp_path):
    for name, corr, refused in (("a", 0.5, False), ("b", 0.9, False)):
        d = tmp_path / name
        d.mkdir()
        _write(d / f"{name}.jsonl", [{"question_id": "Q1", "question": "q1", "end_to_end_ms": 4000},
                                     {"question_id": "Q2", "question": "q2", "end_to_end_ms": 1000,
                                      "quick_refusal": True}])
        _write(d / f"{name}.scores.jsonl", [{"question_id": "Q1", "answerable": True, "refused": refused},
                                            {"question_id": "Q2", "answerable": False, "refused": True}])
        _write(d / f"{name}.faithfulness_v2.jsonl", [{"question_id": "Q1", "faithfulness_v2": 1.0}])
        _write(d / f"{name}.correctness_v2.jsonl", [{"question_id": "Q1", "correctness_v2": corr,
                                                     "correct_enough": corr > 0.8}])
    a, b = report.load_run(str(tmp_path / "a")), report.load_run(str(tmp_path / "b"))
    s = report.summary(b)
    assert s["wrong refusals"] == "0 / 1" and s["correctness"] == "0.900" and s["out-of-scope refused"] == "1 / 1"
    assert s["quick refusals"] == "1" and s["median seconds per answer"] == "2.5"
    better, worse, _, _ = report.compare(a, b)
    assert better == ["Q1"] and worse == []


def test_quality_scores(monkeypatch):
    from ksl_assistant.evaluation.benchmark import quality
    assert quality.context_precision([True, False, True]) == round((1 / 1 + 2 / 3) / 2, 4)
    assert quality.context_precision([False, False]) == 0.0
    assert quality.context_precision([True, True]) == 1.0
    replies = iter([{"verdict": "partly", "reason": "r"}, {"useful": [False, True], "reason": "r"}])
    monkeypatch.setattr(quality, "judge_json", lambda *a, **k: next(replies))
    assert quality.judge_relevancy("q", "a", "rules", "sys")["answer_relevancy"] == 0.5
    out = quality.judge_context("q", "ref", ["c1", "c2"], "rules", "sys")
    assert out["context_precision"] == 0.5 and out["chunks_useful"] == [False, True]
