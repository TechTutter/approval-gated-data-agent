import json

from backend.api import app
from tests.test_agent import FakeLLM, text_turn, tool_turn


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
    assert [e for e, _ in events] == ["tool_call", "tool_result", "thinking", "token", "done"]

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


async def test_stale_running_session_can_be_claimed_again(api):
    import psycopg

    from db.seed import DATABASE_URL

    app.state.llm = FakeLLM([text_turn("recovered")])
    sid = (await api.post("/sessions")).json()["id"]
    await api.post(f"/sessions/{sid}/messages", json={"content": "hi"})
    with psycopg.connect(DATABASE_URL) as conn:  # a run whose process died 31 minutes ago
        conn.execute(
            "UPDATE sessions SET status = 'running', updated_at = now() - interval '31 minutes' WHERE id = %s",
            (sid,),
        )
    events = parse_sse((await api.get(f"/sessions/{sid}/stream")).text)
    assert [e for e, _ in events] == ["thinking", "token", "done"]
