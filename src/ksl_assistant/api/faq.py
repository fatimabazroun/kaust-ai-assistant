"""Popular questions and their ready answers: only what a KSL person approved is ever shown.

Files (data/faq/):
  faq.json      the live, approved list (KSL_FAQ_FILE). Two shapes are read:
                  - the short one: {"approved": true, "month": ..., "questions": [...]}
                  - the full one, written by the review page: {"month": ..., "entries": [...]}, each entry
                    {question, kind: "popular" | "starter", approved, status, answer, system, sources, pages,
                     chunk_keys}. An approved entry with status "ok" and an answer is a ready answer: clicking that
                    question in the widget shows it at once (POST /ready), without search or model.
  review.json   this month's draft from insights/faq_build.py, waiting on the review page (/admin/faq).

Safety: every question is cleaned before it is sent (plain text, at most 200 characters, at most 8 popular
questions); answers come only from the file a person approved; a ready answer whose docs chunks changed in a docs
update is set to "needs_recheck" and is not served until approved again (invalidate()).

Libraries: datetime, json, os, re, tempfile (built in).
"""
import datetime
import json
import os
import re
import tempfile

MAX_QUESTIONS = 8
MAX_CHARS = 200
MAX_ANSWER_CHARS = 6000
_cache = {"key": None, "value": None}
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


def clean(q) -> str:
    if not isinstance(q, str):
        return ""
    q = re.sub(r"\s+", " ", _CONTROL.sub(" ", q)).strip()
    return q[:MAX_CHARS].rstrip()


def clean_answer(a) -> str:
    if not isinstance(a, str):
        return ""
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", a).strip()[:MAX_ANSWER_CHARS]


def _read(path):
    try:
        st = path.stat()
    except OSError:
        return None
    key = (str(path), st.st_mtime_ns, st.st_size)
    if _cache["key"] == key:
        return _cache["value"]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = None
    data = data if isinstance(data, dict) else None
    _cache.update(key=key, value=data)
    return data


def _entries(data) -> list:
    if not data:
        return []
    if isinstance(data.get("entries"), list):
        return [e for e in data["entries"] if isinstance(e, dict)]
    if data.get("approved") is True and isinstance(data.get("questions"), list):     # the short shape
        return [{"question": q, "kind": "popular", "approved": True} for q in data["questions"]]
    return []


def _unique(questions) -> list:
    seen, out = set(), []
    for q in questions:
        c = clean(q)
        if c and c.lower() not in seen:
            seen.add(c.lower())
            out.append(c)
    return out


def load_faq(path, starters=None) -> dict:
    """What GET /faq returns: the approved popular questions and the starter questions ("New here?", from the
    configuration; their ready answers come from the file once approved)."""
    data = _read(path)
    entries = [e for e in _entries(data) if e.get("approved") is True]
    popular = _unique(e.get("question") for e in entries if e.get("kind", "popular") == "popular")[:MAX_QUESTIONS]
    approved_starters = _unique(e.get("question") for e in entries if e.get("kind") == "starter")
    out = {"month": clean((data or {}).get("month", ""))[:20] if popular else "", "questions": popular}
    if starters is not None:
        out["starters"] = _unique(list(starters) + approved_starters)[:3]
    return out


def ready_answer(path, question: str):
    """The approved, up-to-date ready answer for exactly this question (case and spacing ignored), or None."""
    q = clean(question).lower()
    if not q:
        return None
    for e in _entries(_read(path)):
        if (e.get("approved") is True and e.get("status", "ok") == "ok" and clean_answer(e.get("answer"))
                and clean(e.get("question")).lower() == q):
            return e
    return None


def write_json(path, data: dict):
    """Write atomically (a half-written file is never read)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)


def save_review(live_path, review_path, edits: list) -> dict:
    """The review page's "Save approved": merge the person's edits (question wording, answer text, approved tick)
    into the draft's entries by position, and write the live file. Sources, pages and chunk keys always come from
    the draft, never from the browser."""
    draft = json.loads(review_path.read_text(encoding="utf-8"))
    entries = draft.get("entries", [])
    out = []
    for i, e in enumerate(entries):
        ed = edits[i] if i < len(edits) and isinstance(edits[i], dict) else {}
        q = clean(ed.get("question", e.get("question")))
        a = clean_answer(ed.get("answer", e.get("answer")))
        approved = ed.get("approved") is True and bool(q) and bool(a) and e.get("kind") in ("popular", "starter")
        out.append({**{k: e.get(k) for k in ("kind", "asked", "system", "sources", "pages", "chunk_keys")},
                    "question": q, "answer": a, "approved": approved, "status": "ok"})
    live = {"month": clean(draft.get("month", ""))[:20], "updated": datetime.datetime.now().isoformat(timespec="seconds"),
            "entries": out}
    write_json(live_path, live)
    draft["reviewed"] = live["updated"]
    write_json(review_path, draft)
    return {"approved": sum(e["approved"] for e in out), "total": len(out)}


def invalidate(live_path, changed_keys) -> list:
    """After a docs update: ready answers built on chunks that changed or were removed are set to
    "needs_recheck" (no longer served) until approved again. Returns their questions."""
    changed = set(changed_keys or [])
    if not changed or not live_path.exists():
        return []
    data = json.loads(live_path.read_text(encoding="utf-8"))
    hit = []
    for e in data.get("entries", []):
        if e.get("status", "ok") == "ok" and changed & set(e.get("chunk_keys") or []):
            e["status"] = "needs_recheck"
            hit.append(e.get("question", ""))
    if hit:
        write_json(live_path, data)
    return hit
