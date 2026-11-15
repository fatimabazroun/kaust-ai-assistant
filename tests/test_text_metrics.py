"""Quick checks for the text-metrics step (run with: pytest)."""
from pathlib import Path

from ksl_assistant.evaluation.text_metrics import normalise, run, token_f1

FIXTURE = Path(__file__).parent / "fixtures" / "sample_answers.jsonl"
FIELDS = {"id": "question_id", "answer": "answer", "reference": "reference_answer", "group": "persona"}


def test_normalise():
    assert normalise("The  Job, ran!") == "job ran"


def test_token_f1_identical_and_disjoint():
    assert token_f1("run squeue", "run squeue") == 1.0
    assert token_f1("abc", "xyz") == 0.0


def test_run_end_to_end(tmp_path):
    cfg = {"input": str(FIXTURE), "output_dir": str(tmp_path), "fields": FIELDS}
    summary = run(cfg)
    assert summary["n_scored"] == 3                 # Q4 has no reference -> skipped
    assert summary["n_skipped_no_reference"] == 1
    assert (tmp_path / "per_question.csv").exists()
    assert (tmp_path / "summary.json").exists()
    assert 0 <= summary["mean"]["rougeL"] <= 1
    assert "troubleshooting" in summary["by_group"]
