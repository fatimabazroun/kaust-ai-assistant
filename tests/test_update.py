"""The update's decisions (skip, no change, switch, refuse) with a fake Steps: no Qdrant, no models, seconds."""
import pytest

from ksl_assistant.ingestion.update import CheckFailed, compare, run


class FakeSteps:
    def __init__(self, chunks, score):
        self.chunks, self.score, self.calls = chunks, score, []

    def build_chunks(self, docs_path):
        return self.chunks

    def build_index(self, chunks, collection, reuse_from, unchanged_keys):
        self.calls.append(("index", collection, reuse_from, len(unchanged_keys)))

    def check(self, collection):
        return self.score

    def switch_alias(self, alias, collection):
        self.calls.append(("switch", alias, collection))

    def delete_collection(self, collection):
        self.calls.append(("delete", collection))


def cfg(tmp_path):
    return {"chunks": {"output_dir": str(tmp_path / "chunks")},
            "qdrant": {"url": "", "alias": "ksl_docs", "collection_prefix": "ksl_docs", "keep_last": 2},
            "check": {"max_drop": 0.02}, "state_file": str(tmp_path / "state.json"), "log_dir": str(tmp_path / "log"),
            "faq_file": str(tmp_path / "faq" / "faq.json")}


A = [{"key": "p1#0", "text": "Use sbatch.", "url": "u1"}, {"key": "p2#0", "text": "Use squeue.", "url": "u2"}]


def test_compare():
    new = [{"key": "p1#0", "text": "Use sbatch!", "url": "u1"}, {"key": "p3#0", "text": "New page.", "url": "u3"}]
    d = compare(A, new)
    assert d["changed"] == ["p1#0"] and d["added"] == ["p3#0"] and d["removed"] == ["p2#0"] and d["unchanged"] == 0


def test_first_run_switches_then_same_commit_skips(tmp_path):
    c = cfg(tmp_path)
    s = FakeSteps(A, 0.80)
    out = run(c, "docs", "abc", steps=s)
    assert out["result"] == "switched" and s.calls[-1][0] == "switch"
    assert (tmp_path / "faq" / "docs_updated").exists()      # running chatbots drop their cached answers
    assert run(c, "docs", "abc", steps=FakeSteps(A, 0.80))["result"] == "skipped"


def test_new_commit_without_chunk_change(tmp_path):
    c = cfg(tmp_path)
    run(c, "docs", "abc", steps=FakeSteps(A, 0.80))
    out = run(c, "docs", "def", steps=FakeSteps(A, 0.80))
    assert out["result"] == "no_chunk_change" and out["state"]["commit"] == "def"


def test_changed_docs_reuse_unchanged_vectors_and_keep_two_builds(tmp_path):
    c = cfg(tmp_path)
    run(c, "docs", "a1", steps=FakeSteps(A, 0.80))
    first = run(c, "docs", "a2", steps=FakeSteps(A + [{"key": "p3#0", "text": "x", "url": "u3"}], 0.81))
    s = FakeSteps(A + [{"key": "p3#0", "text": "y", "url": "u3"}], 0.81)
    out = run(c, "docs", "a3", steps=s)
    index_call = [x for x in s.calls if x[0] == "index"][0]
    assert index_call[2] == first["state"]["collection"] and index_call[3] == 2     # 2 unchanged chunks reused
    assert out["state"]["previous"] == [first["state"]["collection"]]
    assert any(x[0] == "delete" for x in s.calls)                                  # the oldest build is removed


def test_worse_index_is_not_switched(tmp_path):
    c = cfg(tmp_path)
    run(c, "docs", "a1", steps=FakeSteps(A, 0.80))
    s = FakeSteps(A + [{"key": "p9#0", "text": "z", "url": "u9"}], 0.70)
    with pytest.raises(CheckFailed):
        run(c, "docs", "a2", steps=s)
    assert not any(x[0] == "switch" for x in s.calls) and any(x[0] == "delete" for x in s.calls)
