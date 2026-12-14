"""The "Popular this month" questions the widget shows. Only a list a KSL person approved is ever shown:
`python -m ksl_assistant.insights.popular_questions` writes a draft from last month's questions, a person checks
and edits it, sets "approved": true and saves it as data/faq/faq.json (KSL_FAQ_FILE). Until then the widget shows
its fixed starter questions.

The file is read again only when it changes, and every question is cleaned before it is sent (plain text, at most
200 characters, at most 8 questions), so a mistake in the file cannot break or inject anything into the widget.

Libraries: json, re (built in).
"""
import json
import re

MAX_QUESTIONS = 8
MAX_CHARS = 200
_cache = {"key": None, "value": None}
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


def clean(q) -> str:
    if not isinstance(q, str):
        return ""
    q = re.sub(r"\s+", " ", _CONTROL.sub(" ", q)).strip()
    return q[:MAX_CHARS].rstrip()


def load_faq(path) -> dict:
    empty = {"month": "", "questions": []}
    try:
        st = path.stat()
    except OSError:
        return empty
    key = (str(path), st.st_mtime_ns, st.st_size)
    if _cache["key"] == key:
        return _cache["value"]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return empty
    if not isinstance(data, dict) or data.get("approved") is not True:
        value = empty
    else:
        seen, qs = set(), []
        for q in data.get("questions", []) if isinstance(data.get("questions"), list) else []:
            c = clean(q)
            if c and c.lower() not in seen:
                seen.add(c.lower())
                qs.append(c)
        value = {"month": clean(data.get("month", ""))[:20], "questions": qs[:MAX_QUESTIONS]}
    _cache.update(key=key, value=value)
    return value
