"""Automatic index update: when the KSL docs change, rebuild what the chatbot searches.

    docs (pushed commit) -> chunks -> compare with the live chunks -> new Qdrant collection -> check -> switch

Safe by design:
  - a new collection is built for every update; the live one is never changed in place;
  - the chatbot searches an alias (configs: qdrant.alias), which is moved to the new collection in one step only
    after the check passes, so users never see a half-built index;
  - if the check fails, the alias stays on the old collection and the run ends with an error, so the GitHub run turns
    red and the reason is in logs/update/last_summary.md;
  - a commit that was already indexed is skipped, and docs edits that change no chunk (e.g. a typo in a comment)
    only record the new commit.

The work of each stage (building chunks, embedding, indexing, measuring) is in steps.py, which uses the same code as
the experiments. This file only decides what runs, in which order, and what is kept.

Run:  python -m ksl_assistant.ingestion.update --config configs/update_pipeline.yaml --docs-path <docs> [--commit <sha>] [--force]
Libraries: argparse, datetime, hashlib, json, pathlib (built in); pyyaml through utils.config.
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path

from ksl_assistant.utils.config import load_config
from ksl_assistant.utils.logging import get_logger

log = get_logger(__name__)


class CheckFailed(RuntimeError):
    """The new index finds clearly fewer facts than the live one: it is not switched on."""


class Flagged(RuntimeError):
    """New or changed docs text reads like instructions to the model (possible prompt injection): a person checks it
    first, then runs the update again with --accept-flagged."""


def scan_chunks(chunks: list[dict], keys: set) -> dict:
    """Security scan of the new and changed chunks before they are indexed (RAG secret sprawl and poisoned entries):
      - real keys and tokens are replaced with [REDACTED] in the chunk itself, so they can never be retrieved or shown;
      - text that reads like instructions to the model ("ignore previous instructions", control tokens) is listed."""
    from ksl_assistant.guardrails.security import find_secrets, looks_like_injection, remove_secrets
    secrets, injection = [], []
    for c in chunks:
        if c["key"] not in keys:
            continue
        kinds = find_secrets(c["text"])
        if kinds:
            c["text"] = remove_secrets(c["text"])
            secrets.append(f"{c['key']} ({', '.join(kinds)})")
        if looks_like_injection(c["text"], docs=True):
            injection.append(c["key"])
    return {"secrets": secrets, "injection": injection}


def _hash(chunk: dict) -> str:
    return hashlib.sha256((chunk.get("url", "") + "\n" + chunk["text"]).encode("utf-8")).hexdigest()


def compare(old: list[dict], new: list[dict]) -> dict:
    """Which chunks were added, changed or removed (by chunk key and content)."""
    a = {c["key"]: _hash(c) for c in old}
    b = {c["key"]: _hash(c) for c in new}
    return {"added": sorted(k for k in b if k not in a),
            "changed": sorted(k for k in b if k in a and a[k] != b[k]),
            "removed": sorted(k for k in a if k not in b),
            "unchanged": sum(1 for k in b if k in a and a[k] == b[k])}


def _read_state(path: Path) -> dict:
    return json.loads(path.read_text()) if path.is_file() else {}


def _write_state(path: Path, state: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(state, indent=2))


def _summary(cfg: dict, lines: list[str]) -> None:
    out = Path(cfg["log_dir"]) / "last_summary.md"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines) + "\n")
    for line in lines:
        log.info(line)


def run(cfg: dict, docs_path: str, commit: str = "", force: bool = False, steps=None,
        accept_flagged: bool = False) -> dict:
    """One update. `steps` is the object doing the real work (steps.Steps); tests pass a fake one."""
    if steps is None:
        from ksl_assistant.ingestion.steps import Steps
        steps = Steps(cfg)
    state_path = Path(cfg["state_file"])
    state = _read_state(state_path)
    now = datetime.datetime.now()
    head = [f"# KSL Assistant index update, {now:%Y-%m-%d %H:%M}", "", f"Docs commit: `{commit or 'local copy'}`", ""]

    if commit and commit == state.get("commit") and not force:
        _summary(cfg, head + ["Already indexed: nothing to do."])
        return {"result": "skipped", "state": state}

    # 1. chunks from the docs, compared with the live ones
    old = []
    if state.get("chunks_file") and Path(state["chunks_file"]).is_file():
        old = [json.loads(line) for line in Path(state["chunks_file"]).read_text().splitlines() if line.strip()]
    chunks = steps.build_chunks(docs_path)
    diff = compare(old, chunks)
    change = (f"Chunks: {len(chunks)} ({len(diff['added'])} new, {len(diff['changed'])} changed, "
              f"{len(diff['removed'])} removed, {diff['unchanged']} unchanged)")
    if old and not (diff["added"] or diff["changed"] or diff["removed"]) and not force:
        state.update({"commit": commit or state.get("commit"), "checked": now.isoformat(timespec="seconds")})
        _write_state(state_path, state)
        _summary(cfg, head + [change, "", "The docs changed but no chunk did: the live index stays."])
        return {"result": "no_chunk_change", "diff": diff, "state": state}

    # 1b. security scan of what is new or changed (everything on the first build)
    scan = scan_chunks(chunks, set(diff["added"]) | set(diff["changed"]))
    notes = []
    if scan["secrets"]:
        notes += ["", f"Secrets removed before indexing ({len(scan['secrets'])} chunks; please also remove them from "
                      "the docs):"] + [f"- {k}" for k in scan["secrets"][:20]]
    if scan["injection"]:
        notes += ["", f"Text that reads like instructions to the model ({len(scan['injection'])} chunks):"] + \
                 [f"- {k}" for k in scan["injection"][:20]]
        if not accept_flagged:
            _summary(cfg, head + [change] + notes + ["", "Not indexed: a person should check these chunks first. If "
                                                     "they are fine, run the update again with --accept-flagged."])
            raise Flagged(f"{len(scan['injection'])} chunks read like instructions to the model")

    # 2. save this build's chunks (each build has its own folder and collection, named by date and time)
    build, n = f"{now:%Y%m%d_%H%M%S}", 1
    taken = {state.get("collection"), *state.get("previous", [])}
    while (Path(cfg["chunks"]["output_dir"]) / build).exists() or f"{cfg['qdrant']['collection_prefix']}_{build}" in taken:
        n += 1
        build = f"{now:%Y%m%d_%H%M%S}_{n}"       # never reuse a name, even for two runs in the same second
    chunk_dir = Path(cfg["chunks"]["output_dir"]) / build
    chunk_dir.mkdir(parents=True)
    chunk_file = chunk_dir / "chunks.jsonl"
    chunk_file.write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in chunks))

    # 3. new collection (unchanged chunks reuse their stored vectors from the live collection)
    q = cfg["qdrant"]
    collection = f"{q['collection_prefix']}_{build}"
    steps.build_index(chunks, collection, reuse_from=state.get("collection"), unchanged_keys=set(
        k["key"] for k in chunks if k["key"] not in diff["added"] and k["key"] not in diff["changed"]))

    # 4. check before switching
    new_score = steps.check(collection)
    old_score = state.get("check_score")
    idx, chk = getattr(steps, "last_index", {}) or {}, getattr(steps, "last_check", {}) or {}
    lines = head + [change] + notes
    if idx:
        lines.append(f"Embedded {idx.get('embedded')} chunks, reused {idx.get('reused')} from the live index")
    lines += ["", f"Retrieval check, new index: {new_score:.3f}" + (f" (live: {old_score:.3f})" if old_score is not None
                                                                    else "")]
    if chk:
        lines.append(f"Pages found in the top 5: {chk['found']}/{chk['questions']} questions"
                     + (f"; {chk['skipped_missing_page']} left out (their page is no longer in the docs)"
                        if chk.get("skipped_missing_page") else ""))
    if old_score is not None and new_score < old_score - cfg["check"]["max_drop"]:
        steps.delete_collection(collection)
        _summary(cfg, lines + ["", f"Not switched: the new index finds clearly fewer facts (allowed drop "
                                   f"{cfg['check']['max_drop']}). The chatbot keeps the live index."])
        raise CheckFailed(f"check {new_score:.3f} < live {old_score:.3f} - {cfg['check']['max_drop']}")

    # 5. switch, then keep only the last few builds
    steps.switch_alias(q["alias"], collection)
    builds = list(dict.fromkeys(c for c in [collection, state.get("collection")] + state.get("previous", []) if c))
    kept = builds[: q["keep_last"]]
    for old_collection in builds[q["keep_last"]:]:
        steps.delete_collection(old_collection)
    state = {"commit": commit or state.get("commit"), "collection": collection, "chunks_file": str(chunk_file),
             "check_score": new_score, "previous": kept[1:], "switched": now.isoformat(timespec="seconds")}
    _write_state(state_path, state)
    # 6. ready answers built on chunks that changed or were removed are taken offline until KSL approves them again
    from ksl_assistant.api.faq import invalidate
    faq_file = Path(os.environ.get("KSL_FAQ_FILE", cfg.get("faq_file", "data/faq/faq.json")))
    rechecked = invalidate(faq_file, set(diff["changed"]) | set(diff["removed"]))
    if rechecked:
        lines += ["", f"Ready answers to re-check on /admin/faq ({len(rechecked)}; not shown until approved again):"] + \
                 [f"- {q}" for q in rechecked]
    # 7. answers cached from before this update are out of date: every running chatbot drops them (answer_cache.py)
    from ksl_assistant.api.answer_cache import mark_docs_updated
    mark_docs_updated(faq_file)
    _summary(cfg, lines + ["", f"Switched: `{q['alias']}` now points to `{collection}`."])
    return {"result": "switched", "diff": diff, "state": state}


def main() -> None:
    ap = argparse.ArgumentParser(description="Update the KSL Assistant's search index from the docs.")
    ap.add_argument("--config", default="configs/update_pipeline.yaml")
    ap.add_argument("--docs-path", default="", help="the docs source folder (default: docs.path in the config)")
    ap.add_argument("--commit", default="", help="the docs commit being indexed (the GitHub workflow passes it)")
    ap.add_argument("--force", action="store_true", help="rebuild even if nothing changed")
    ap.add_argument("--qdrant-url", default="", help="overrides qdrant.url in the config (Ibex jobs use a free port)")
    ap.add_argument("--accept-flagged", action="store_true",
                    help="index chunks the security scan flagged, after a person has checked them")
    args = ap.parse_args()
    cfg = load_config(args.config)
    if args.qdrant_url:
        cfg["qdrant"]["url"] = args.qdrant_url
    docs = args.docs_path or cfg["docs"]["path"]
    if not docs:
        raise SystemExit("No docs folder: pass --docs-path or set docs.path in the config.")
    try:
        out = run(cfg, docs, args.commit, args.force, accept_flagged=args.accept_flagged)
    except (CheckFailed, Flagged) as e:
        raise SystemExit(f"Update refused: {e}")
    log.info("Result: %s", out["result"])


if __name__ == "__main__":
    main()
