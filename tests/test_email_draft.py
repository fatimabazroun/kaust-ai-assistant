"""Tests for the helpdesk email draft. Run: python -m pytest -q"""
from urllib.parse import unquote

from ksl_assistant.api.email_draft import MAX_MAILTO, draft

HIST = [{"role": "user", "content": "my gpu job is stuck pending"},
        {"role": "assistant", "content": "Hi! On Ibex, check the REASON column ..."},
        {"role": "user", "content": "it still says Resources after 2 days, job 12345"}]


def test_ibex_address_and_fields():
    d = draft(HIST, {"system": "Ibex", "where": "batch partition", "job_id": "12345",
                     "error": "Reason=Resources", "modules": "cuda/12.4.1"})
    assert d["to"] == "ibex@hpc.kaust.edu.sa"
    assert d["subject"].startswith("[Ibex] it still says Resources")
    for part in ("Job ID: 12345", "Error message: Reason=Resources", "Modules / environment: cuda/12.4.1",
                 "- my gpu job is stuck pending", "My jobscript is attached."):
        assert part in d["body"]
    assert d["mailto"].startswith("mailto:ibex@hpc.kaust.edu.sa?subject=")
    assert unquote(d["mailto"].split("&body=")[1]) == d["body"]


def test_shaheen_and_general_go_to_help():
    assert draft(HIST, {"system": "Shaheen III"})["to"] == "help@hpc.kaust.edu.sa"
    assert draft(HIST, {})["to"] == "help@hpc.kaust.edu.sa"


def test_empty_fields_left_out():
    d = draft(HIST, {"system": "Ibex"})
    assert "Error message:" not in d["body"] and "Job ID:" not in d["body"]


def test_long_draft_is_shortened():
    d = draft(HIST, {"system": "Ibex", "error": "x " * 1500})
    assert len(d["mailto"]) <= MAX_MAILTO and d["shortened"]
    assert d["body"].endswith("Thank you,")


def test_api_endpoint():
    import os
    os.environ["KSL_FAKE_ENGINE"] = "1"
    from fastapi.testclient import TestClient
    from ksl_assistant.api import app as api
    api._recent.clear()
    with TestClient(api.app) as c:
        r = c.post("/email-draft", json={"history": HIST, "system": "Ibex", "job_id": "12345"})
        assert r.status_code == 200 and r.json()["to"] == "ibex@hpc.kaust.edu.sa"


def test_draft_without_a_job_has_no_jobscript_line():
    d = draft([], {"problem": "My account on Shaheen III is locked", "system": "Shaheen III"})
    assert "I need help with: My account on Shaheen III is locked" in d["body"]
    assert "jobscript" not in d["body"] and "Earlier in my chat" not in d["body"]
