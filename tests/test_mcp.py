"""The MCP server at /mcp (api/mcp_server.py): the tool is listed and answers like the chat. Needs the mcp package."""
import json
import os

import pytest

pytest.importorskip("mcp")
os.environ["KSL_FAKE_ENGINE"] = "1"

from fastapi.testclient import TestClient  # noqa: E402

from ksl_assistant.api import app as api  # noqa: E402

HEAD = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}


def rpc(c, method, params=None, rid=1, version="2025-06-18"):
    body = {"jsonrpc": "2.0", "id": rid, "method": method, "params": params or {}}
    r = c.post("/mcp", headers={**HEAD, "MCP-Protocol-Version": version}, content=json.dumps(body))
    return r.status_code, (r.json() if r.content else None)


def test_older_mcp_client_lists_and_calls_the_tool():
    api._recent.clear()
    with TestClient(api.app) as c:
        code, init = rpc(c, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                           "clientInfo": {"name": "test", "version": "1"}})
        assert code == 200 and init["result"]["serverInfo"]["name"] == "ksl-docs"
        r = c.post("/mcp", headers={**HEAD, "MCP-Protocol-Version": "2025-06-18"},
                   content=json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}))
        assert r.status_code == 202
        _, tools = rpc(c, "tools/list", rid=2)
        names = [t["name"] for t in tools["result"]["tools"]]
        assert names == ["ask_ksl_docs"]
        assert tools["result"]["tools"][0]["annotations"]["readOnlyHint"] is True
        _, out = rpc(c, "tools/call", {"name": "ask_ksl_docs", "arguments": {"question": "How do I cancel a job on Ibex?"}},
                     rid=3)
        text = out["result"]["content"][0]["text"]
        assert out["result"].get("isError") is not True and "scancel" in text and "docs.hpc.kaust.edu.sa" in text


def test_mcp_refuses_other_hosts():
    with TestClient(api.app, base_url="http://evil.example.com") as c:
        r = c.post("/mcp", headers={**HEAD, "MCP-Protocol-Version": "2025-06-18"},
                   content=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}))
        assert r.status_code in (400, 403, 421)              # DNS rebinding protection
