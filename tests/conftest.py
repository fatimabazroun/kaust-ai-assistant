"""Shared test setup: every test starts with an empty answer cache (it is one per process, like in production)."""
import pytest


@pytest.fixture(autouse=True)
def _empty_answer_cache():
    try:
        from ksl_assistant.api import app as api
    except Exception:                       # tests that never load the app
        yield
        return
    api.cache.clear()
    yield
    api.cache.clear()
