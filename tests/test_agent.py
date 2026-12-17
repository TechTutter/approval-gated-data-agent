import asyncio
from types import SimpleNamespace as NS

import pytest
from mcp import Client

from backend import agent
from mcp_server.server import mcp as mcp_server


class FakeStream:
    def __init__(self, msg):
        self.msg = msg

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def __aiter__(self):
        for b in self.msg.content:
            if b.type == "text":
                yield NS(
                    type="content_block_delta", delta=NS(type="thinking_delta", thinking="hmm")
                )
                yield NS(type="content_block_delta", delta=NS(type="text_delta", text=b.text))

    async def get_final_message(self):
        return self.msg


class FakeLLM:
    """Replays scripted assistant turns and records what it was sent."""

    def __init__(self, turns):
        self.turns = iter(turns)
        self.messages = NS(stream=self.stream)

    def stream(self, **kwargs):
        return FakeStream(next(self.turns))


class Block(NS):
    def model_dump(self, **_):
        return dict(vars(self))


def tool_turn(*calls):
    blocks = [Block(type="tool_use", id=f"t{i}", name=n, input=a) for i, (n, a) in enumerate(calls)]
    return NS(content=blocks, stop_reason="tool_use", usage=NS(input_tokens=10, output_tokens=1))


def text_turn(text):
    return NS(
        content=[Block(type="text", text=text)],
        stop_reason="end_turn",
        usage=NS(input_tokens=10, output_tokens=1),
    )


async def collect(turns, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_MODEL", "fake")
    messages = [{"role": "user", "content": "q"}]
    async with Client(mcp_server) as mcp:
        events = [e async for e in agent.run(messages, mcp, FakeLLM(turns))]
    return events, messages


async def test_loop_runs_tools_until_end_turn(seeded, monkeypatch):
    sql = "SELECT count(*) FROM orders WHERE status = 'cancelled'"
    events, messages = await collect(
        [tool_turn(("run_query", {"sql": sql})), text_turn("391")], monkeypatch
    )
    types = [e["type"] for e in events]
    assert types == ["tool_call", "tool_result", "thinking", "token", "done"]
    assert '"rows":[[' in events[1]["result"] and not events[1]["is_error"]
    assert [m["role"] for m in messages] == ["user", "assistant", "user", "assistant"]
    assert events[-1]["usage"] == {"input_tokens": 20, "output_tokens": 2}


async def test_thinking_only_turn_is_nudged_once(seeded, monkeypatch):
    def thinking_turn():
        return NS(
            content=[Block(type="thinking", thinking="I will call run_query")],
            stop_reason="end_turn",
            usage=NS(input_tokens=10, output_tokens=1),
        )

    events, messages = await collect([thinking_turn(), text_turn("391")], monkeypatch)
    assert [e["text"] for e in events if e["type"] == "token"] == ["391"]
    assert [m["role"] for m in messages] == ["user", "assistant"]  # the nudge is not persisted

    _, messages = await collect([thinking_turn(), thinking_turn()], monkeypatch)
    assert len(messages) == 2  # only once: the second empty turn ends the run


async def test_tool_errors_go_back_to_the_model(seeded, monkeypatch):
    events, _ = await collect(
        [tool_turn(("run_query", {"sql": "DELETE FROM orders"})), text_turn("no")], monkeypatch
    )
    assert events[1]["is_error"]


async def test_tool_budget_stops_runaway_loop(seeded, monkeypatch):
    runaway = [tool_turn(("list_tables", {})) for _ in range(agent.MAX_TOOL_CALLS + 10)]
    events, _ = await collect(runaway, monkeypatch)
    results = [e for e in events if e["type"] == "tool_result"]
    assert sum(not r["is_error"] for r in results) == agent.MAX_TOOL_CALLS
    assert events[-1]["type"] == "error"


class PingForever(FakeStream):
    """A model that died behind a server that keeps the stream alive with pings."""

    async def __aiter__(self):
        while True:
            await asyncio.sleep(0.01)
            yield NS(type="ping")


async def test_stream_without_content_times_out(seeded, monkeypatch):
    monkeypatch.setattr(agent, "LLM_TIMEOUT", 0.2)
    monkeypatch.setenv("ANTHROPIC_MODEL", "fake")
    llm = NS(messages=NS(stream=lambda **_: PingForever(None)))
    async with Client(mcp_server) as mcp:
        with pytest.raises(TimeoutError):
            [e async for e in agent.run([{"role": "user", "content": "q"}], mcp, llm)]
