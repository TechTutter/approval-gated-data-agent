import json

import httpx
import pytest
from mcp import Client

from backend.api import app
from mcp_server.server import mcp as mcp_server
from tests.test_agent import FakeLLM, text_turn, tool_turn


@pytest.fixture
async def api(seeded, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_MODEL", "fake")
    async with Client(mcp_server) as mcp:
        app.state.mcp = mcp
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield client


def parse_sse(body: str) -> list[tuple[str, dict]]:
    events = []
    for chunk in body.strip().split("\n\n"):
        fields = dict(line.split(": ", 1) for line in chunk.splitlines() if ": " in line)
        if "event" in fields:
            events.append((fields["event"], json.loads(fields["data"])))
    return events


async def test_message_streams_events_in_order_and_persists(api):
    app.state.llm = FakeLLM([tool_turn(("list_tables", {})), text_turn("5 tables")])
    sid = (await api.post("/sessions")).json()["id"]
    assert (
        await api.post(f"/sessions/{sid}/messages", json={"content": "how many tables?"})
    ).status_code == 202
    # A second message while queued is refused.
    assert (
        await api.post(f"/sessions/{sid}/messages", json={"content": "again"})
    ).status_code == 409

    events = parse_sse((await api.get(f"/sessions/{sid}/stream")).text)
    assert [e for e, _ in events] == ["tool_call", "tool_result", "token", "done"]

    session = (await api.get(f"/sessions/{sid}")).json()
    assert session["status"] == "idle"
    assert [m["role"] for m in session["messages"]] == ["user", "assistant", "user", "assistant"]

    # Nothing queued: the stream ends immediately.
    assert [e for e, _ in parse_sse((await api.get(f"/sessions/{sid}/stream")).text)] == ["done"]


async def test_model_failure_becomes_error_event(api):
    app.state.llm = FakeLLM([])  # StopIteration on first call
    sid = (await api.post("/sessions")).json()["id"]
    await api.post(f"/sessions/{sid}/messages", json={"content": "hi"})
    events = parse_sse((await api.get(f"/sessions/{sid}/stream")).text)
    assert [e for e, _ in events] == ["error", "done"]
    assert (await api.get(f"/sessions/{sid}")).json()["status"] == "idle"
