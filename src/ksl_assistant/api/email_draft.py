"""The helpdesk email draft (KSL Assistant Style Guide, "Contacting support").

After the email tips, the widget offers "Want me to draft an email to the helpdesk?". If yes, it asks the user for
what the checklist still misses (system, partition or filesystem, exact error, modules, job ID) and calls
POST /email-draft. This file writes a short draft from the chat and those answers, and a mailto: link that opens the
user's own email app with To, Subject and Body filled in. The user checks it, attaches the jobscript, and sends it
from their own KAUST address: the bot never sends email.

A fixed template (no model), so the address and the checklist are always exact and the draft is instant.
Libraries: urllib.parse (builds the mailto: link; built into Python).
"""
from urllib.parse import quote

IBEX_HELP = "ibex@hpc.kaust.edu.sa"
GENERAL_HELP = "help@hpc.kaust.edu.sa"
MAX_MAILTO = 1800          # some email apps cut longer mailto: links


def _short(text: str, n: int) -> str:
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 1].rsplit(" ", 1)[0] + "…"


def draft(history: list, details: dict) -> dict:
    """history: the chat so far [{"role", "content"}]; details: the user's answers (system, where, error, modules,
    job_id, tried). Returns {"to", "subject", "body", "mailto", "shortened"}."""
    system = (details.get("system") or "").strip()
    to = IBEX_HELP if system.lower() == "ibex" else GENERAL_HELP
    questions = [t["content"].strip() for t in history if t.get("role") == "user" and t.get("content", "").strip()]
    problem = (details.get("problem") or "").strip() or (questions[-1] if questions else "") or \
        (details.get("error") or "a problem")
    if questions and questions[-1] == problem:
        questions = questions[:-1]
    subject = f"[{system or 'KSL'}] {_short(problem, 70)}"

    rows = [("System", system), ("Partition or filesystem", details.get("where")),
            ("Job ID", details.get("job_id")), ("Error message", details.get("error")),
            ("Modules / environment", details.get("modules")), ("What I already tried", details.get("tried"))]
    lines = ["Hello KSL support,", "", f"I need help with: {problem}", ""]
    lines += [f"{k}: {v.strip()}" for k, v in rows if v and v.strip()]
    if lines[-1] == "":
        lines.pop()
    if questions:
        lines += ["", "Earlier in my chat with the KSL Documentation Assistant I asked:"]
        lines += [f"- {_short(q, 200)}" for q in questions[-3:]]
    if (details.get("job_id") or "").strip():
        lines += ["", "My jobscript is attached."]          # only when it is about a job
    lines += ["", "Thank you,"]
    body = "\n".join(lines)

    def link(b):
        return f"mailto:{to}?subject={quote(subject)}&body={quote(b)}"

    shortened, base = False, body
    while len(link(body)) > MAX_MAILTO and len(base) > 200:
        base = base[: int(len(base) * 0.85)].rsplit("\n", 1)[0]
        body = base + "\n\n(shortened; details in the attachment)\n\nThank you,"
        shortened = True
    return {"to": to, "subject": subject, "body": body, "mailto": link(body), "shortened": shortened}
