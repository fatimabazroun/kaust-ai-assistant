"""The web service: what the docs-site widget (and anything else) talks to.

  GET  /health  -> is it up, which model is loaded (for whoever hosts it, and for monitoring)
  POST /chat    -> {"message": "...", "history": [{"role": "user"|"assistant", "content": "..."}]}
                   returns the reply as the user sees it, plus its kind, system, sources and email tips
  POST /chat/stream -> the same request; the reply arrives as server-sent events while the model writes it:
                   stage (searching / answering), delta (a piece of raw text), done (the same JSON as /chat), error
  GET  /faq     -> the KSL-approved "Popular this month" questions (faq.py), or none
  POST /email-draft -> {"history": [...], "system", "where", "job_id", "error", "modules", "tried"}
                   returns a helpdesk email draft and a mailto: link (email_draft.py); nothing is sent

Deployment basics built in: only the docs site may call it from a browser (CORS, KSL_ALLOWED_ORIGINS); a limit of
KSL_RATE_LIMIT_PER_MIN questions per minute per visitor; question length and history limits; every question and
reply is written to a daily log file (KSL_LOG_DIR) so KSL can review the answers; errors return a clear message
instead of crashing the service.

Run (from the repo root):  python -m ksl_assistant.api --port 8000   (or: uvicorn ksl_assistant.api.app:app)
Settings: configs/assistant.yaml + environment variables (settings.py). The flow: rag/graph.py.
Libraries: fastapi (web framework), pydantic (checks the request and reply format), uvicorn (runs it);
collections, datetime, json, logging, time (built in).
"""
import collections
import datetime
import hmac
import json
import logging
import threading
import queue
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from starlette.concurrency import run_in_threadpool
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from ..rag.postprocess import REFUSAL, finish
from .email_draft import draft
from . import answer_cache
from . import faq as faq_store
from .faq import load_faq
from ..guardrails.security import (Signer, leaks_prompt, looks_like_injection, neutralize, redact, remove_secrets,
                                   remove_user_addresses, safe_links, strip_hidden)
from .settings import Settings

log = logging.getLogger("ksl-chatbot")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
settings = Settings.load()
state = {"engine": None, "run": None, "error": None}
signer = Signer(settings.history_secret)
cache = answer_cache.AnswerCache(settings.answer_cache_size, settings.answer_cache_days,
                                 marker=settings.faq_file.parent / "docs_updated")
if not settings.history_secret:
    log.warning("KSL_HISTORY_SECRET not set: a random key is used; chats lose earlier context after a restart")
_queue = {"waiting": 0, "lock": threading.Lock()}


@asynccontextmanager
async def lifespan(app):
    """Load the models once, when the service starts (a few minutes on a GPU)."""
    try:
        from ..rag.assistant import Assistant, FakeAssistant
        from ..rag.graph import build_graph
        state["engine"] = FakeAssistant() if settings.fake_engine else Assistant(settings)
        state["run"] = build_graph(state["engine"])
        log.info("Engine ready: %s", state["engine"].description)
    except Exception as e:                       # keep the service up so /health can report the problem
        state["error"] = f"{type(e).__name__}: {e}"
        log.exception("Engine failed to load")
    settings.log_dir.mkdir(parents=True, exist_ok=True)
    _clean_old_logs()
    if _start_mcp():
        async with _mcp["server"].session_manager.run():
            yield
    else:
        yield


app = FastAPI(title="KSL Documentation Assistant", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"], expose_headers=["X-Request-ID"])

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                               "script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
}


@app.middleware("http")
async def limits_and_headers(request: Request, call_next):
    """LLM10: refuse oversized requests before reading them. LLM05: safe headers on every response.
    Trace: every request gets an ID (X-Request-ID), also written in its log lines, so one visitor's problem can be
    found in the logs."""
    request.state.rid = uuid.uuid4().hex[:12]
    size = request.headers.get("content-length")
    if size and size.isdigit() and int(size) > settings.max_body_bytes:
        _security_event("too_large", request)
        return JSONResponse({"detail": "Request too large."}, status_code=413,
                            headers={"X-Request-ID": request.state.rid})
    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.rid
    if request.url.path.startswith("/widget/"):            # browsers check for a new widget version on every load
        response.headers["Cache-Control"] = "no-cache"
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    return response


# The widget files (ui/widget: ksl-chat.js, boopface-adapter.js, demo.html), served from the same host as the API
_mcp = {"server": None, "routes": []}


def _start_mcp() -> bool:
    """The MCP server at /mcp (api/mcp_server.py), made fresh at each start of the app (its session manager runs
    once per instance). False when it is off or the mcp package is missing."""
    if not settings.mcp_enabled:
        return False
    from .mcp_server import build
    for r in _mcp["routes"]:
        app.router.routes.remove(r)
    _mcp["server"], _mcp["routes"] = None, []
    try:                                         # the mcp package is optional: without it, the chatbot still runs
        _mcp["server"], _mcp["routes"] = build(lambda q, who: mcp_ask(q, who), settings.mcp_allowed_hosts)
    except ImportError as e:
        log.warning("MCP is off: the mcp package is missing or too old (%s). Install it with: pip install "
                    "'mcp>=2.3'", e)
        return False
    app.router.routes.extend(_mcp["routes"])
    return True


app.mount("/widget", StaticFiles(directory=str(Path(__file__).resolve().parents[1] / "ui" / "widget")),
          name="widget")


class Turn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(max_length=20000)
    sig: str = Field(default="", max_length=128)     # assistant replies carry the server's signature


class ChatRequest(BaseModel):
    message: str = Field(min_length=1)
    history: list[Turn] = []
    greet: bool = True         # add "Hi!" to the first reply; the widget sends false (it shows its own welcome)


class EmailRequest(BaseModel):
    history: list[Turn] = []
    problem: str = Field(default="", max_length=1000)    # what they need help with (the form; else their last question)
    system: str = Field(default="", max_length=20)
    where: str = Field(default="", max_length=200)       # partition or filesystem
    job_id: str = Field(default="", max_length=50)
    error: str = Field(default="", max_length=2000)
    modules: str = Field(default="", max_length=500)
    tried: str = Field(default="", max_length=1000)


class Source(BaseModel):
    title: str                 # the page title (from the docs), or the link text the model wrote
    url: str
    section: str = ""          # the section the link points to, when known
    system: str = ""           # Ibex | Shaheen III | Shaheen III and Ibex | general, when known


class ChatResponse(BaseModel):
    reply: str                 # what the user sees (markdown)
    question: str              # the standalone question that was searched (the message, or its rewrite)
    kind: str                  # answer | partial | refusal | clarify ("How can I help you?", thanks …) | email (form)
    system: str                # Ibex | Shaheen III | both | general
    sources: list[Source]
    email_tips: list[str]
    followup: str = ""         # "Still not working? …": the widget shows it, with an email button, when topics repeat
    pages: list[str] = []      # the top docs pages the search found (no #anchors): how the widget spots a repeated topic
    request_id: str = ""       # the same ID as in the log line; the widget sends it back with 👍/👎 (/feedback)
    chunk_keys: list[str] = [] # only for the monthly build (admin key): which docs chunks the answer used
    hit_urls: list[str] = []   # only for the tests (admin key): the links of the chunks found, best first (Recall@5, MRR)
    flags: list[str] = []      # only for the tests (admin key): what the safety checks caught (prompt_leak, ...)
    tokens_in: int | None = None   # only for the tests (admin key): tokens the model read / wrote for this answer
    tokens_out: int | None = None
    ready: bool = False        # a KSL-approved ready answer (POST /ready), not written by the model now
    sig: str                   # the widget sends this back with the reply in later history


class FeedbackRequest(BaseModel):
    request_id: str = Field(min_length=6, max_length=40)
    rating: str = Field(pattern="^(up|down)$")
    comment: str = Field(default="", max_length=300)      # "What was wrong?" (optional, only with 👎)


# Answers that can be rated: request ID -> time. Only IDs the server itself handed out are accepted, each once,
# for up to a day (bounded: the oldest are forgotten first), so nobody can flood the log with made-up ratings.
_rateable: "collections.OrderedDict[str, float]" = collections.OrderedDict()
RATEABLE_MAX, RATEABLE_SECONDS = 20000, 86400


def _remember_rateable(rid: str):
    if not rid:
        return
    with _queue["lock"]:
        _rateable[rid] = time.time()
        while len(_rateable) > RATEABLE_MAX:
            _rateable.popitem(last=False)


_recent = collections.defaultdict(collections.deque)   # visitor -> times of their recent questions


def _client_id(request: Request) -> str:
    """The visitor's address. X-Forwarded-For is only read behind our own proxy (KSL_TRUST_PROXY=1): otherwise
    anyone could send a different made-up address each time and escape the rate limit (LLM10)."""
    fwd = request.headers.get("x-forwarded-for") if settings.trust_proxy else None
    return fwd.split(",")[-1].strip() if fwd else (request.client.host if request.client else "unknown")


def _rate_limited(who: str, limit: int = None) -> bool:
    now = time.time()
    if len(_recent) > 10000:                          # forget visitors with no recent questions (bounded memory)
        for k in [k for k, q in _recent.items() if not q or now - q[-1] > 60]:
            del _recent[k]
    q = _recent[who]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= (limit or settings.rate_limit_per_min):
        return True
    q.append(now)
    return False


def _write_log(entry: dict):
    """LLM02: secrets a user pasted (passwords, tokens, keys, IP addresses) are hidden before anything is written."""
    for k in ("question", "search_question", "model_answer"):
        if isinstance(entry.get(k), str):
            entry[k] = redact(entry[k])
    path = settings.log_dir / f"chat_{datetime.date.today().isoformat()}.jsonl"
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def _security_event(event: str, request: Request = None):
    """Monitoring: blocked or refused requests (too many questions, queue full, too large), one line each, with the
    time and request ID only (no address, no text). observability/security_report.py counts them."""
    try:
        path = settings.log_dir / f"security_{datetime.date.today().isoformat()}.jsonl"
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps({"time": datetime.datetime.now().isoformat(timespec="seconds"), "event": event,
                                "path": request.url.path if request else "",
                                "request_id": getattr(getattr(request, "state", None), "rid", "")}) + "\n")
    except OSError:
        log.warning("Could not write the security log")


def _clean_old_logs():
    """LLM02: delete review logs older than KSL_LOG_RETENTION_DAYS."""
    cutoff = datetime.date.today() - datetime.timedelta(days=settings.log_retention_days)
    for f in [f for pat in ("chat_*.jsonl", "security_*.jsonl", "feedback_*.jsonl")
              for f in settings.log_dir.glob(pat)]:
        try:
            if datetime.date.fromisoformat(f.stem.split("_", 1)[1]) < cutoff:
                f.unlink()
        except ValueError:
            pass


def _trusted_history(turns: list) -> list:
    """LLM01: keep only assistant replies this server signed (and the question before each), cut to a size budget,
    with control tokens removed. A made-up "assistant" turn is dropped together with its question."""
    out = []
    for i, t in enumerate(turns):
        if t.role == "assistant":
            if signer.verify(t.content, t.sig) and out and out[-1]["role"] == "user":
                out.append({"role": "assistant", "content": t.content})
            elif out and out[-1]["role"] == "user":
                out.pop()
        elif not out or out[-1]["role"] == "assistant":
            out.append({"role": "user", "content": neutralize(t.content)})
    if out and out[-1]["role"] == "user":            # a question without a (signed) reply
        out.pop()
    total, kept = 0, []
    for t in reversed(out):                           # newest first, within the character budget (LLM10)
        total += len(t["content"])
        if total > settings.max_history_chars:
            break
        kept.append(t)
    kept.reverse()
    if kept and kept[0]["role"] == "assistant":
        kept.pop(0)
    return kept


@app.get("/health")
def health():
    eng = state["engine"]
    return {"status": "ok" if eng else "error", "engine": eng.description if eng else None,
            "error": state["error"]}


def _is_admin(request: Request) -> bool:
    """The monthly build (insights/faq_build.py) and the review page send KSL_ADMIN_TOKEN in X-KSL-Admin. Turned off
    when no token is set. Admin questions skip the rate limit and are not written to the review log (they are not
    visitors' questions and must not count as popular)."""
    token = settings.admin_token
    given = request.headers.get("x-ksl-admin", "")
    return bool(token) and bool(given) and hmac.compare_digest(token, given)


def _admit(req: ChatRequest, request: Request):
    """The checks every question goes through before the model sees it. Returns (question, trusted history)."""
    if state["run"] is None:
        raise HTTPException(503, "The assistant is starting or unavailable. Please try again in a few minutes.")
    question = strip_hidden(req.message)          # LLM01: no hidden comments with instructions reach the model
    if not question:
        raise HTTPException(422, "Please type a question.")
    if len(question) > settings.max_question_chars:
        raise HTTPException(422, f"Please keep the question under {settings.max_question_chars} characters.")
    if len(req.history) > 2 * settings.max_history_turns:
        raise HTTPException(422, "This conversation is too long. Please start a new chat.")
    if not _is_admin(request) and _rate_limited(_client_id(request)):
        _security_event("rate_limited", request)
        raise HTTPException(429, "Too many questions in a minute. Please wait a moment and try again.")
    return neutralize(question), _trusted_history(req.history)


def _enter_queue(request: Request = None):
    # LLM10: a short queue, not an endless one. "waiting" counts every question in progress: up to max_parallel
    # are answered at once (vLLM; 1 for the in-process model) and up to max_waiting more wait for a free slot.
    parallel = settings.max_parallel if settings.backend == "vllm" else 1
    with _queue["lock"]:
        if _queue["waiting"] >= settings.max_waiting + parallel:
            _security_event("queue_full", request)
            raise HTTPException(503, "The assistant is busy right now. Please try again in a minute.")
        _queue["waiting"] += 1


def _leave_queue():
    with _queue["lock"]:
        _queue["waiting"] -= 1


def _top_pages(hits, n=2):
    """The first n different docs pages among the best chunks (without #anchors)."""
    pages = []
    for h in hits or []:
        page = (h.get("url") or "").split("#")[0]
        if page and page not in pages:
            pages.append(page)
        if len(pages) == n:
            break
    return pages


def _source_cards(found: list, hits: list) -> list:
    """The answer's source links with the page title, section and system of the chunk they point to (the widget's
    source cards). A link to a page that was not among the chunks keeps the title the model wrote."""
    by_url = {}
    for h in hits or []:
        url = h.get("url") or ""
        info = {"title": h.get("page_title") or "", "section": ((h.get("sections") or [""])[0]).split(" › ")[-1],
                "system": h.get("system") or ""}
        by_url.setdefault(url, info)
        by_url.setdefault(url.split("#")[0], {**info, "section": ""})
    cards = []
    for s in found:
        info = by_url.get(s["url"]) or by_url.get(s["url"].split("#")[0]) or {}
        cards.append({"title": info.get("title") or s["title"], "url": s["url"],
                      "section": info.get("section", ""), "system": info.get("system", "")})
    return cards


def _cache_key(req: ChatRequest, question: str, history: list, admin: bool):
    """First questions only, not the tests' (admin) ones: see answer_cache.py."""
    return answer_cache.key(question) if not history and not req.history and not admin else None


def _cached(key, rid):
    """A cached answer for this first question, ready for _respond, or None."""
    out = cache.get(key) if key else None
    if out is not None:
        out["timing"] = {"cached": True}       # no search, no model: the log shows it, without token counts
        out["cached"] = True
    return out


def _respond(out: dict, req: ChatRequest, question: str, history: list, t0: float, streamed: bool,
             rid: str = "", admin: bool = False, cache_key: str = None, via: str = "widget") -> dict:
    """Safety checks on the finished answer, the app's own parts, the review log; the reply as /chat returns it."""
    answer, flags = out["answer"], []
    if looks_like_injection(req.message):                                       # LLM01: flagged and counted
        flags.append("injection_like")
    if strip_hidden(req.message) != req.message.strip():                       # hidden comments were removed
        flags.append("hidden_text_removed")
    if leaks_prompt(answer, getattr(state["engine"], "system_prompt", "")):     # LLM07
        answer, flags = REFUSAL, flags + ["prompt_leak"]
    cleaned = remove_secrets(answer)                                            # LLM02: output filter
    if cleaned != answer:
        answer, flags = cleaned, flags + ["secret_removed"]
    known = " ".join(f"{h.get('url') or ''} {h.get('text') or ''}" for h in out["search"].get("hits") or [])
    answer, n = remove_user_addresses(answer, req.message, known, settings.link_allow)   # LLM01/05: no attacker
    if n:                                                                       # links, even quoted in a refusal
        flags.append("address_removed")
    safe = safe_links(answer, settings.link_allow)                              # LLM05
    if safe != answer:
        flags.append("link_removed")
    question_number = 1 + sum(1 for t in req.history if t.role == "user")
    hits = out["search"].get("hits") or []
    top = max((h.get("score", 0) for h in hits), default=None)
    # nothing in the docs is even close: no question that the docs answer scored this low (benchmark, 15 Dec 2026)
    far_off = bool(out.get("quick_refusal")) or top is None or (
        settings.far_off_below is not None and top < settings.far_off_below)
    result = finish(safe, req.greet and not history, out["search"]["chunk_systems"], out["question"],
                    question_number=question_number, far_off=far_off, intent=out.get("intent", ""))
    if not admin:
        _write_log({"time": datetime.datetime.now().isoformat(timespec="seconds"), "request_id": rid, "question": question,
                    "search_question": out["question"], "history_turns": len(req.history),
                    "model_answer": result["model_answer"], "kind": result["kind"], "system": result["system"],
                    "chunks": out["search"]["chunk_keys"], **out.get("timing", {}),
                    "total_ms": round((time.perf_counter() - t0) * 1000), "truncated": out.get("truncated"),
                    "history_kept": len(history), "flags": flags, "streamed": streamed,
                    "quick_refusal": bool(out.get("quick_refusal")), "intent": out.get("intent", ""),
                    "top_score": max((h.get("score", 0) for h in out["search"].get("hits") or []), default=None),
                    "cached": bool(out.get("cached")), "via": via})
    if result["kind"] in ("answer", "partial", "refusal") and not admin:
        _remember_rateable(rid)
    if cache_key and answer_cache.worth_keeping(out, result["kind"], flags):
        cache.put(cache_key, out)
    return ChatResponse(question=out["question"], sig=signer.sign(result["reply"]),
                        chunk_keys=list(out["search"].get("chunk_keys") or []) if admin else [],
                        hit_urls=[h.get("url") or "" for h in out["search"].get("hits") or []] if admin else [],
                        flags=flags if admin else [],
                        tokens_in=out.get("timing", {}).get("tokens_in") if admin else None,
                        tokens_out=out.get("timing", {}).get("tokens_out") if admin else None,
                        request_id=rid if result["kind"] in ("answer", "partial", "refusal") else "",
                        sources=_source_cards(result["sources"], out["search"].get("hits")),
                        pages=_top_pages(out["search"].get("hits")),
                        **{k: result[k] for k in ("reply", "kind", "system", "email_tips", "followup")}).model_dump()


def mcp_ask(question: str, client: str) -> str:
    """The MCP tool ask_ksl_docs (api/mcp_server.py): one first question, the same checks, queue, cache and log
    as the widget. Raises ValueError with the message the calling AI shows the user."""
    if state["run"] is None:
        raise ValueError("The KSL assistant is starting or unavailable. Please try again in a few minutes.")
    question = strip_hidden(question)
    if not question:
        raise ValueError("Please send a question.")
    if len(question) > settings.max_question_chars:
        raise ValueError(f"Please keep the question under {settings.max_question_chars} characters.")
    if _rate_limited(client, settings.mcp_rate_limit_per_min):
        _security_event("rate_limited", None)
        raise ValueError("Too many questions in a minute. Please wait a moment and try again.")
    req = ChatRequest(message=question, history=[], greet=False)
    q, rid, t0 = neutralize(question), uuid.uuid4().hex[:12], time.perf_counter()
    key = answer_cache.key(q)
    out = _cached(key, rid)
    if out is None:
        try:
            _enter_queue()
        except HTTPException as e:
            raise ValueError(e.detail) from None
        try:
            out = state["run"](q, [])
        finally:
            _leave_queue()
    r = _respond(out, req, q, [], t0, streamed=False, rid=rid, cache_key=key, via="mcp")
    links = [f"- [{s.get('title') or s.get('url')}]({s['url']})" for s in r.get("sources") or [] if s.get("url")]
    return r["reply"] + ("\n\nSources:\n" + "\n".join(links) if links and "](http" not in r["reply"] else "")


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest, request: Request):
    question, history = _admit(req, request)
    t0, admin, rid = time.perf_counter(), _is_admin(request), request.state.rid
    key = _cache_key(req, question, history, admin)
    hit = _cached(key, rid)
    if hit is not None:                        # asked before: no queue, no search, no model
        return _respond(hit, req, question, history, t0, streamed=False, rid=rid, admin=admin)
    _enter_queue(request)
    try:
        out = state["run"](question, history)
    except Exception:
        log.exception("Answer failed")
        raise HTTPException(500, "Something went wrong while answering. Please try again, or contact "
                                 "help@hpc.kaust.edu.sa.")
    finally:
        _leave_queue()
    return _respond(out, req, question, history, t0, streamed=False, rid=rid, admin=admin, cache_key=key)


def _event(name: str, data) -> str:
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.post("/chat/stream")
def chat_stream(req: ChatRequest, request: Request):
    """Like /chat, but the text arrives while the model writes it. The pieces are raw model text: the widget shows
    them as plain text only. The final "done" event carries the checked reply (leak check, link allow-list, the
    app's own parts), which replaces the streamed text; so the checks are the same as for /chat."""
    question, history = _admit(req, request)
    stop = threading.Event()
    rid = request.state.rid
    admin = _is_admin(request)          # the load test and the monthly build: not logged, no rate limit

    key = _cache_key(req, question, history, admin)

    async def events():
        # The answer is made in its own thread and handed over piece by piece. When the visitor presses stop or
        # closes the chat (the connection drops), `stop` is set: the thread stops after the current piece, closes
        # the model's stream (vLLM stops generating) and releases the GPU lock, so the next question starts at once.
        # The queue place is taken here, inside the stream, so it is always given back.
        hit = _cached(key, rid)
        if hit is not None:                    # asked before: the whole answer at once, like a quick refusal
            yield _event("done", _respond(hit, req, question, history, time.perf_counter(), streamed=True,
                                          rid=rid, admin=admin))
            return
        try:
            _enter_queue(request)
        except HTTPException as e:
            yield _event("error", {"detail": e.detail})
            return
        t0 = time.perf_counter()
        pieces: "queue.Queue" = queue.Queue()

        def work():
            it = state["run"].stream(question, history, stop=stop)
            try:
                for item in it:
                    pieces.put(item)
                    if stop.is_set():
                        break
            except Exception as e:                       # noqa: BLE001 - reported to the visitor below
                pieces.put(("error", e))
            finally:
                it.close()                               # releases the GPU lock even when stopped mid-answer
                pieces.put(None)

        threading.Thread(target=work, daemon=True, name=f"answer-{rid}").start()
        try:
            while True:
                if await request.is_disconnected():
                    stop.set()
                    break
                try:
                    item = await run_in_threadpool(pieces.get, True, 0.25)
                except queue.Empty:
                    continue
                if item is None:
                    break
                kind, value = item
                if kind == "error":
                    log.error("Streamed answer failed", exc_info=value)
                    yield _event("error", {"detail": "Something went wrong while answering. Please try again, or "
                                                     "contact help@hpc.kaust.edu.sa."})
                    break
                if kind == "done":
                    yield _event("done", _respond(value, req, question, history, t0, streamed=True, rid=rid,
                                                  admin=admin, cache_key=key))
                elif kind == "delta":
                    yield _event("delta", {"text": value})
                else:
                    yield _event("stage", {"stage": value})
        finally:                                     # stop, closed chat, or finished
            stop.set()
            _leave_queue()

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/faq")
def faq():
    """The approved "Popular this month" questions (empty until KSL approves a list) and the starter questions."""
    return load_faq(settings.faq_file, starters=settings.starter_questions)


class ReadyRequest(BaseModel):
    question: str = Field(min_length=1, max_length=300)


@app.post("/ready")
def ready(req: ReadyRequest, request: Request):
    """A popular or starter question the visitor clicked: its KSL-approved ready answer at once (no search, no
    model), or 404 so the widget asks it the normal way. Logged like any question (with "ready": true), so clicks
    count as asked; rateable with thumbs like any answer."""
    admin = _is_admin(request)                 # the test job: not logged (must not count as asked), no rate limit
    if not admin and _rate_limited(_client_id(request)):
        _security_event("rate_limited", request)
        raise HTTPException(429, "Too many questions in a minute. Please wait a moment and try again.")
    e = faq_store.ready_answer(settings.faq_file, req.question)
    if not e:
        raise HTTPException(404, "No ready answer for this question.")
    rid, q, answer = request.state.rid, faq_store.clean(e["question"]), faq_store.clean_answer(e["answer"])
    if admin:
        return ChatResponse(reply=answer, question=q, kind="answer", system=e.get("system") or "general",
                            sources=[s for s in (e.get("sources") or []) if isinstance(s, dict)][:5], email_tips=[],
                            ready=True, sig=signer.sign(answer)).model_dump()
    _write_log({"time": datetime.datetime.now().isoformat(timespec="seconds"), "request_id": rid, "question": q,
                "search_question": q, "history_turns": 0, "model_answer": answer, "kind": "answer",
                "system": e.get("system") or "general", "chunks": e.get("chunk_keys") or [], "flags": [],
                "streamed": False, "ready": True, "total_ms": 0})
    _remember_rateable(rid)
    return ChatResponse(reply=answer, question=q, kind="answer", system=e.get("system") or "general",
                        sources=[s for s in (e.get("sources") or []) if isinstance(s, dict)][:5],
                        email_tips=[], pages=[p for p in (e.get("pages") or []) if isinstance(p, str)][:5],
                        request_id=rid, ready=True, sig=signer.sign(answer)).model_dump()


# ----- the monthly review page (/admin/faq): only with KSL_ADMIN_TOKEN; the proxy allows it from KAUST only -----
def _require_admin(request: Request):
    if not settings.admin_token:
        raise HTTPException(404, "Not found.")
    if not _is_admin(request):
        _security_event("admin_denied", request)
        raise HTTPException(401, "Wrong or missing admin key.")


@app.get("/admin/faq")
def admin_page():
    """The review page itself (no data in it; the data needs the admin key)."""
    if not settings.admin_token:
        raise HTTPException(404, "Not found.")
    return FileResponse(Path(__file__).resolve().parent.parent / "ui" / "admin" / "faq_review.html",
                        headers={"Cache-Control": "no-store"})


@app.get("/admin/faq/data")
def admin_data(request: Request):
    _require_admin(request)
    def read(p):
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
    review, live = read(settings.faq_review_file), read(settings.faq_file)
    pending = bool(review) and not review.get("reviewed")
    recheck = [e.get("question") for e in (live or {}).get("entries", []) if e.get("status") == "needs_recheck"]
    return {"pending": pending, "review": review, "live": live, "needs_recheck": recheck, "build": dict(_build)}


# "Make a new draft now" on the review page: the monthly build, run inside the chatbot in the background
_build = {"running": False, "done": 0, "total": 0, "error": "", "finished": ""}


class BuildRequest(BaseModel):
    period: str = Field(default="last", pattern="^(last|this)$")     # last month, or this month so far


@app.post("/admin/faq/build")
def admin_build(req: BuildRequest, request: Request):
    _require_admin(request)
    from ..insights import faq_build, popular_questions as pq
    with _queue["lock"]:
        if _build["running"]:
            raise HTTPException(409, "A draft is already being made.")
        _build.update(running=True, done=0, total=0, error="", finished="")
    month = pq.last_month() if req.period == "last" else datetime.date.today().strftime("%Y-%m")

    def asker(q: str) -> dict:
        t0 = time.perf_counter()
        question = neutralize(faq_store.clean(q))
        out = state["run"](question, [], understand=False)     # clean standalone questions: straight to search
        return _respond(out, ChatRequest(message=question, greet=False), question, [], t0, streamed=False, admin=True)

    def progress(i, n):
        _build.update(done=i, total=n)

    def work():
        try:
            draft = faq_build.build("", "", month, settings.log_dir, method="words", pause=0, asker=asker,
                                    starter_list=settings.starter_questions, progress=progress,
                                    workers=4 if settings.backend == "vllm" else 1)
            faq_store.write_json(settings.faq_review_file, draft)
            _build.update(done=len(draft["entries"]), total=len(draft["entries"]))
        except Exception as e:                            # noqa: BLE001 - shown on the review page
            log.exception("Draft build failed")
            _build["error"] = str(e)[:300]
        finally:
            _build.update(running=False, finished=datetime.datetime.now().isoformat(timespec="seconds"))

    threading.Thread(target=work, daemon=True, name="faq-build").start()
    return {"started": True, "month": month}


class ReviewSave(BaseModel):
    entries: list[dict] = Field(default_factory=list, max_length=40)


@app.post("/admin/faq/save")
def admin_save(req: ReviewSave, request: Request):
    _require_admin(request)
    if not settings.faq_review_file.exists():
        raise HTTPException(404, "No draft to save.")
    result = faq_store.save_review(settings.faq_file, settings.faq_review_file, req.entries)
    log.info("Popular questions saved: %s of %s approved", result["approved"], result["total"])
    return result


@app.post("/feedback")
def feedback(req: FeedbackRequest, request: Request):
    """👍/👎 on one answer, matched to its log line by the request ID. Written to feedback_<date>.jsonl: time, ID,
    rating and the optional comment (secrets removed). Nothing else about the visitor."""
    if _rate_limited(_client_id(request)):
        _security_event("rate_limited", request)
        raise HTTPException(429, "Too many requests in a minute. Please wait a moment and try again.")
    with _queue["lock"]:
        given = _rateable.pop(req.request_id, None)          # each answer can be rated once
    if given is None or time.time() - given > RATEABLE_SECONDS:
        raise HTTPException(404, "This answer can no longer be rated.")
    entry = {"time": datetime.datetime.now().isoformat(timespec="seconds"), "request_id": req.request_id,
             "rating": req.rating, "comment": redact(neutralize(req.comment)).strip() if req.rating == "down" else ""}
    try:
        path = settings.log_dir / f"feedback_{datetime.date.today().isoformat()}.jsonl"
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    except OSError:
        log.warning("Could not write the feedback log")
    return {"ok": True}


@app.post("/email-draft")
def email_draft(req: EmailRequest, request: Request):
    """A helpdesk email draft and a mailto: link; no model, nothing is sent."""
    if _rate_limited(_client_id(request)):
        _security_event("rate_limited", request)
        raise HTTPException(429, "Too many requests in a minute. Please wait a moment and try again.")
    details = {k: neutralize(v) for k, v in req.model_dump(exclude={"history"}).items()}
    users = [{"role": "user", "content": neutralize(t.content)} for t in req.history if t.role == "user"]
    return draft(users, details)      # only the user's own questions go into their email
