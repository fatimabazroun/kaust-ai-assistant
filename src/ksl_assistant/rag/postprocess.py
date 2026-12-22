"""The parts of a reply that the app adds around the model's answer (KSL Assistant Style Guide), so they are always
exact: the "Hi!" on the first reply, the "Still not working?" helpdesk line chosen by system, and the tips for writing a
good helpdesk email. Also reads what the answer is (normal, partial, refusal), which system it is about, and its
source links. No models here: plain text rules, so this file is fully tested without a GPU (tests/test_postprocess.py).

Libraries: re (built into Python).
"""
import re

REFUSAL = "This isn't covered in the KSL documentation. Please contact help@hpc.kaust.edu.sa and the team can help."
MORE_HELP = "Anything else you need help with?"      # after a refusal (neutral voice, no system names)
# "Still not working? …" is returned with every answer; the widget shows it only when the visitor keeps asking
# about the same topic (the answer's top docs pages repeat those of a recent answer): a sign they are stuck.
IBEX_HELP = "ibex@hpc.kaust.edu.sa"
GENERAL_HELP = "help@hpc.kaust.edu.sa"

# Contact Us page guidance (docs.hpc.kaust.edu.sa/contact_us.html), shown for partial answers and refusals
EMAIL_TIPS = [
    "The KSL system (Ibex or Shaheen III), and the SLURM partition or filesystem involved.",
    "What happened, with the exact error message.",
    "The software environment: programming environment, compiler, modules, and the login node used.",
    "The jobscript, attached if possible, and the steps to reproduce the problem.",
    "No large files: the support team will say in the ticket how to share data.",
]

_LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+)\)")
_GAP = re.compile(r"(doesn't|does not|don't|do not) cover", re.I)


def answer_kind(answer: str) -> str:
    """refusal = the fixed sentence; partial = answers part and names what is missing; otherwise answer."""
    a = answer.strip()
    if a.startswith(REFUSAL[:40]):
        return "refusal"
    if _GAP.search(a):
        return "partial"
    return "answer"


def _names(text: str):
    t = text.lower()
    return "ibex" in t, "shaheen" in t


def answer_system(answer: str, chunk_systems=(), question: str = "") -> str:
    """Which system the reply is about: "Ibex", "Shaheen III", "both" or "general". A question that names one system
    decides it; otherwise the answer text; if that names neither, the systems of the chunks it was given."""
    qi, qs = _names(question)
    if qi != qs:
        return "Ibex" if qi else "Shaheen III"
    text = answer.lower()
    ib, sh = "ibex" in text, "shaheen" in text
    if not (ib or sh):
        s = set(chunk_systems)
        ib = "Ibex" in s
        sh = "Shaheen III" in s
    if ib and sh:
        return "both"
    if ib:
        return "Ibex"
    if sh:
        return "Shaheen III"
    return "general"


def sources(answer: str) -> list:
    """The links on the answer's last Source/Sources line (and the lines after it, when the model puts one link per
    line), as [{"title", "url"}]."""
    lines = answer.strip().splitlines()
    for i in range(len(lines) - 1, -1, -1):
        if lines[i].strip().lower().startswith(("source:", "sources:")):
            found = _LINK.findall("\n".join(lines[i:]))
            return [{"title": t, "url": u} for t, u in dict.fromkeys(found)]
    return []


def _named_system(text: str) -> str:
    """Which system a message names: Ibex (the Ibex team, ibex@), Shaheen III (help@), both, or general."""
    t = (text or "").lower()
    ibex, shaheen = bool(re.search(r"\bibex\b", t)), bool(re.search(r"\bshaheen", t))
    return "both" if ibex and shaheen else "Ibex" if ibex else "Shaheen III" if shaheen else "general"


def helpdesk_line(system: str) -> str:
    """Shown by the widget when the visitor keeps asking about the same topic, with a button that opens the
    email form (Ibex questions go to the Ibex team, everything else to the KSL support team)."""
    if system == "Ibex":
        return "Still not working? The Ibex team can look at your case."
    return "Still not working? The KSL support team can look at your case."


def strip_app_parts(reply: str) -> str:
    """A reply as the model wrote it: without the "Hi!", the helpdesk line and the email tips the app added.
    Used when earlier replies are shown to the model again, so it does not learn to write them itself."""
    text = reply.strip()
    text = re.sub(r"^Hi!\s*", "", text)
    text = text.split("\n\nWhat to include in the email:")[0]
    text = text.split("\n\n" + MORE_HELP)[0]
    if text.startswith(FAR_OFF_REPLY) and len(text) <= len(FAR_OFF_REPLY) + 2:
        text = REFUSAL
    text = re.sub(r"\n*(Still stuck\? Contact|Still not working\? The) [^\n]*$", "", text.strip())
    return text.strip()


FAR_OFF_REPLY = "This isn't covered in the KSL documentation."


def finish(answer: str, first_reply: bool, chunk_systems=(), question: str = "", question_number: int = 1,
           far_off: bool = False, intent: str = "") -> dict:
    """The reply as the user sees it, plus what the widget needs to show it.

    The app adds, never the model:
      "Hi!"                    on the first reply of a chat
      email tips               on partial answers and on refusals of KSL-related questions (what to put in a
                               helpdesk email); the widget offers to draft that email
      "Anything else …?"       after a refusal, to keep the conversation going
      followup                 "Still not working? …", sent by the widget as its own short message after the
                               answer (the widget shows it when the visitor keeps asking about the same topic)
    far_off: nothing in the docs is even close (the search found nothing related): the reply is only "This isn't
    covered in the KSL documentation." + "Anything else …?", with no email help, since the helpdesk can't help with
    e.g. booking a room either.
    intent: a message that was not a question (graph.py, the understand step): the app's short reply, sent as it is.
    question_number counts the visitor's questions in this chat, this one included."""
    answer = answer.strip()
    if intent == "offtopic":            # clearly unrelated (the model said so before any search): the short refusal
        return {"reply": FAR_OFF_REPLY + "\n\n" + MORE_HELP, "model_answer": REFUSAL, "kind": "refusal",
                "system": "general", "sources": [], "email_tips": [], "followup": ""}
    if intent == "email":               # "draft an email to KSL": the widget opens the email form under the reply,
        return {"reply": answer, "model_answer": answer, "kind": "email",   # with the team they named selected
                "system": _named_system(question), "sources": [], "email_tips": [], "followup": ""}
    if intent:
        return {"reply": answer, "model_answer": answer, "kind": "clarify", "system": "general", "sources": [],
                "email_tips": [], "followup": ""}
    kind = answer_kind(answer)
    system = "general" if kind == "refusal" else answer_system(answer, chunk_systems, question)
    if kind == "refusal" and far_off:
        text = FAR_OFF_REPLY + "\n\n" + MORE_HELP
        if first_reply:
            text = "Hi! " + text
        return {"reply": text, "model_answer": answer, "kind": "refusal", "system": "general", "sources": [],
                "email_tips": [], "followup": ""}
    text = answer
    if first_reply:
        text = ("Hi! " + text) if text[:1].isalnum() else ("Hi!\n\n" + text)
    followup = ""
    if kind in ("answer", "partial"):
        followup = helpdesk_line(system)
    tips = EMAIL_TIPS if kind in ("partial", "refusal") else []
    if tips:
        text += "\n\nWhat to include in the email:\n" + "\n".join(f"{i}. {t}" for i, t in enumerate(tips, 1))
    if kind == "refusal":
        text += "\n\n" + MORE_HELP
    return {"reply": text, "model_answer": answer, "kind": kind, "system": system,
            "sources": sources(answer), "email_tips": tips, "followup": followup}
