"""The assistant as an MCP server, so people can ask the KSL docs from Claude, VS Code, Cursor and other MCP apps.

MCP (Model Context Protocol) is the open standard AI apps use to call tools. This adds one tool, ask_ksl_docs, at
the chatbot's own address: https://<the chatbot>/mcp (Streamable HTTP, stateless, plain JSON replies). A user adds
that address as a connector / MCP server in their app; when their AI needs KSL information it calls the tool and
gets the same answer, with sources, the chat widget gives.

Every call goes through the same path as a widget question (api/app.py: length limit, rate limit, the queue, the
answer cache, the safety checks on the answer, the chat log with via="mcp"). Its own rate limit,
KSL_MCP_RATE_LIMIT_PER_MIN (30): apps that connect through their maker's servers (e.g. Claude's connectors) share a
few addresses, so the widget's per-visitor limit would be far too small.

Settings: KSL_MCP_ENABLED (1 = on; 0 turns /mcp off), KSL_MCP_ALLOWED_HOSTS (the chatbot's public host name(s),
comma-separated: MCP requests with any other Host header are refused, against DNS rebinding; empty = only
localhost, for testing), KSL_MCP_RATE_LIMIT_PER_MIN.

Libraries: mcp (the official MCP Python SDK, MCPServer), pydantic (its tool description).
"""
from typing import Annotated, Callable

from pydantic import Field

ASK_DESCRIPTION = (
    "Answer a question about the KAUST Supercomputing Lab (KSL) systems Ibex and Shaheen III from the official "
    "KSL documentation (docs.hpc.kaust.edu.sa): logging in, Slurm jobs and job scripts, GPUs, modules and "
    "software, conda and containers, storage and quotas, data transfer, errors and troubleshooting. Returns the "
    "answer with links to the documentation pages it comes from, or says when the documentation does not cover "
    "it. Ask one self-contained question per call and name the system (Ibex or Shaheen III) when it matters.")


def build(ask: Callable[[str, str], str], allowed_hosts: list):
    """The MCP server and its /mcp route. ask(question, client) -> the answer text (raises ValueError with a
    message for the user when the question is refused)."""
    from mcp.server.mcpserver import Context, MCPServer
    from mcp.server.mcpserver.exceptions import ToolError
    from mcp.server.transport_security import TransportSecuritySettings
    from mcp.types import ToolAnnotations

    server = MCPServer(
        name="ksl-docs", title="Exa, the KSL documentation assistant", version="1.0",
        website_url="https://docs.hpc.kaust.edu.sa",
        instructions="Use ask_ksl_docs for questions about KAUST's Ibex and Shaheen III supercomputers. Answers come "
                     "only from the KSL documentation; for account problems the user should contact the helpdesk "
                     "named in the answer.")

    @server.tool(name="ask_ksl_docs", title="Ask the KSL documentation", description=ASK_DESCRIPTION,
                 annotations=ToolAnnotations(readOnlyHint=True, destructiveHint=False, idempotentHint=True,
                                             openWorldHint=False))
    def ask_ksl_docs(question: Annotated[str, Field(
            description="One self-contained question in English, e.g. 'How do I request 2 A100 GPUs for a batch "
                        "job on Ibex?'", min_length=1, max_length=2000)], ctx: Context) -> str:
        try:
            return ask(question, _client(ctx))
        except ValueError as e:               # refused (busy, too long, too many): the reason is shown to the user
            raise ToolError(str(e)) from None

    hosts = [h.strip() for h in allowed_hosts if h.strip()]
    security = TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=hosts + [f"{h}:*" for h in hosts] + ["127.0.0.1:*", "localhost:*", "127.0.0.1", "localhost",
                                                           "testserver"],
        allowed_origins=[f"https://{h}" for h in hosts] + ["http://127.0.0.1:*", "http://localhost:*"])
    web = server.streamable_http_app(streamable_http_path="/mcp", stateless_http=True, json_response=True,
                                     transport_security=security, max_request_body_size=65536)
    return server, web.routes


def _client(ctx) -> str:
    """The caller's address, for the rate limit (the connection's, not a header anyone could set)."""
    try:
        req = ctx.request_context.request
        return f"mcp:{req.client.host}" if req is not None and req.client else "mcp:unknown"
    except Exception:                         # noqa: BLE001 - no request details: one shared limit
        return "mcp:unknown"
