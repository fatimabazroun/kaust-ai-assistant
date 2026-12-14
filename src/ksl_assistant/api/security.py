"""Security checks around the model, following the OWASP Top 10 for LLM Applications (2025). SECURITY.md maps each
risk to the code. Everything here is plain text handling, fully tested without a GPU (tests/test_security.py).

  neutralize      LLM01  removes chat-control tokens (<|im_start|>, <|im_end|>, <think>) from user text, history and
                         documentation, so nobody can fake a system or assistant turn inside a message
  sign / verify   LLM01  earlier assistant replies come back from the browser; only replies this server signed are
                         shown to the model again, so a user cannot invent "assistant" turns that steer it
  redact          LLM02  hides passwords, tokens, keys and IP addresses in the review logs
  leaks_prompt    LLM07  catches an answer that repeats the assistant's instructions
  safe_links      LLM05  keeps links only to KSL/KAUST pages (and the KSL GitHub); any other link becomes plain text

Libraries: hmac, hashlib, re, secrets, urllib.parse (all built into Python).
"""
import hashlib
import hmac
import re
import secrets
from urllib.parse import urlparse

# ---------- LLM01: chat-control tokens ----------
_CONTROL = re.compile(r"<\|[^|<>\n]{1,40}\|>|</?think>", re.I)


def neutralize(text: str) -> str:
    """Text with the model's control tokens removed (they would otherwise be read as real turn boundaries)."""
    return _CONTROL.sub("", text or "")


# ---------- LLM01: signed history ----------
class Signer:
    """HMAC signatures for the replies the server sends, so returned history can be trusted.
    The key comes from KSL_HISTORY_SECRET; if it is not set, a random key is made at start-up (chats then lose their
    earlier context after a restart, which is harmless)."""

    def __init__(self, secret: str = ""):
        self.key = (secret or secrets.token_hex(32)).encode()

    def sign(self, text: str) -> str:
        return hmac.new(self.key, text.encode("utf-8"), hashlib.sha256).hexdigest()

    def verify(self, text: str, sig: str) -> bool:
        return bool(sig) and hmac.compare_digest(self.sign(text), sig)


# ---------- LLM02: redaction in logs ----------
_SECRETS = [
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S), "[REDACTED KEY]"),
    (re.compile(r"\bssh-(rsa|ed25519|dss)\s+[A-Za-z0-9+/=]{40,}"), "[REDACTED KEY]"),
    (re.compile(r"(?i)\b(password|passwd|pwd|passphrase|token|secret|api[_-]?key|access[_-]?key)\b(\s*[:=]\s*|\s+is\s+)\S+"),
     r"\1\2[REDACTED]"),
    (re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._\-]{16,}"), "Bearer [REDACTED]"),
    (re.compile(r"\b(ghp|gho|github_pat|hf|sk|xox[abp])_[A-Za-z0-9_\-]{16,}"), "[REDACTED TOKEN]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED TOKEN]"),
    (re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b"), "[IP]"),
]


def redact(text: str) -> str:
    for pattern, repl in _SECRETS:
        text = pattern.sub(repl, text)
    return text


# ---------- LLM07: system prompt leakage ----------
def leaks_prompt(answer: str, system_prompt: str, min_len: int = 40, hits: int = 2) -> bool:
    """True if the answer repeats at least `hits` distinctive lines of the instructions."""
    norm = lambda s: re.sub(r"\s+", " ", s).strip().lower()  # noqa: E731
    a = norm(answer)
    lines = [norm(x.lstrip("-* ")) for x in system_prompt.splitlines()]
    lines = [x for x in lines if len(x) >= min_len]
    return sum(1 for x in lines if x in a) >= hits


# ---------- LLM05: link allow-list ----------
DEFAULT_LINK_ALLOW = ["kaust.edu.sa", "github.com/kaust-rccl"]
_MD_LINK = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
_BARE = re.compile(r"(?<![(\[])\bhttps?://[^\s<>)\]]+")


def link_allowed(url: str, allow=DEFAULT_LINK_ALLOW) -> bool:
    u = urlparse(url)
    if u.scheme != "https" or not u.hostname:
        return False
    host, path = u.hostname.lower(), u.path or "/"
    for rule in allow:
        rhost, _, rpath = rule.lower().partition("/")
        if (host == rhost or host.endswith("." + rhost)) and (not rpath or path.lower().startswith("/" + rpath)):
            return True
    return False


_CODE = re.compile(r"(```.*?```|`[^`\n]*`)", re.S)


def safe_links(text: str, allow=DEFAULT_LINK_ALLOW) -> str:
    """Markdown and bare links outside the allow-list become plain text (the link is removed, the words stay).
    Code blocks and inline code are left as they are: commands like `pip install ...` must stay exact, and the
    widget never makes code clickable."""
    def md(m):
        return m.group(0) if link_allowed(m.group(2), allow) else f"{m.group(1)} (link removed)"

    def bare(m):
        return m.group(0) if link_allowed(m.group(0), allow) else "(link removed)"

    parts = _CODE.split(text)
    return "".join(p if i % 2 else _BARE.sub(bare, _MD_LINK.sub(md, p)) for i, p in enumerate(parts))
