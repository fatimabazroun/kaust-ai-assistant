"""Repeated first questions are answered from memory, without the search or the model.

Only the first question of a chat is cached: a follow-up ("and on shaheen?") means something different in every
chat. Two questions count as the same when they match after lower-casing and ignoring spaces and punctuation
("How do I cancel a job?" = "how do i cancel a job"). What is kept is the answer before the app adds its own
parts, so the greeting, the helpdesk line and the safety checks are applied again each time.

Not cached: answers that were cut off, flagged by a safety check (injection-like question, a leak, a removed
secret), short replies ("thanks", "hi": they are fast anyway), and the tests' questions (admin key), so the tests
always measure the real pipeline.

Entries expire after KSL_ANSWER_CACHE_DAYS (7) and the oldest go first past KSL_ANSWER_CACHE_SIZE (2000). A docs
update clears everything: the update job (ingestion/update.py) touches the file docs_updated next to the ready
answers (data/faq/), and the cache checks that file's time on every lookup. One cache per running process (with
several app copies behind a load balancer, each has its own; a shared Redis is the next step if that matters).

Libraries: collections, copy, re, threading, time (built in).
"""
import collections
import copy
import re
import threading
import time
from pathlib import Path

CACHEABLE = ("answer", "partial", "refusal")
_WORDS = re.compile(r"[\w$./~-]+")


def key(question: str) -> str:
    """The same question, however it is typed: words only, lower case ("$USER" and "/ibex/user" kept)."""
    words = _WORDS.findall(question.lower())
    return " ".join(w.strip(".") for w in words if w.strip("."))


class AnswerCache:
    def __init__(self, size: int = 2000, days: float = 7, marker: Path = None):
        self.size, self.ttl, self.marker = size, days * 86400, marker
        self._items: "collections.OrderedDict[str, tuple]" = collections.OrderedDict()
        self._lock = threading.Lock()
        self._cleared = time.time()
        self.hits = 0

    def _docs_changed(self) -> bool:
        try:
            return self.marker is not None and self.marker.stat().st_mtime > self._cleared
        except OSError:
            return False

    def clear(self) -> None:
        with self._lock:
            self._items.clear()
            self._cleared = time.time()

    def get(self, k: str):
        """The cached answer (a copy), or None."""
        if not k or self.size <= 0:
            return None
        if self._docs_changed():
            self.clear()
            return None
        with self._lock:
            item = self._items.get(k)
            if item is None:
                return None
            saved_at, out = item
            if time.time() - saved_at > self.ttl:
                del self._items[k]
                return None
            self._items.move_to_end(k)
            self.hits += 1
            return copy.deepcopy(out)

    def put(self, k: str, out: dict) -> None:
        if not k or self.size <= 0:
            return
        with self._lock:
            self._items[k] = (time.time(), copy.deepcopy(out))
            self._items.move_to_end(k)
            while len(self._items) > self.size:
                self._items.popitem(last=False)

    def __len__(self):
        return len(self._items)


def worth_keeping(out: dict, kind: str, flags: list) -> bool:
    return kind in CACHEABLE and not flags and not out.get("truncated") and not out.get("cached")


def mark_docs_updated(faq_file: Path) -> Path:
    """For the update job: tell every running chatbot that cached answers are out of date."""
    marker = Path(faq_file).parent / "docs_updated"
    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.write_text(time.strftime("%Y-%m-%dT%H:%M:%S") + "\n", encoding="utf-8")
    return marker
