import psycopg
import pytest
from mcp import Client

from backend import store
from backend.api import app
from db.seed import DATABASE_URL, seed
from mcp_server.server import mcp as mcp_server
from tests.test_agent import FakeLLM, text_turn, tool_turn
from tests.test_api import parse_sse


def product(pid=1):
    with psycopg.connect(DATABASE_URL) as conn:
        return conn.execute("SELECT price, stock FROM products WHERE id = %s", (pid,)).fetchone()


@pytest.fixture
async def hitl(api):
    yield api
    with psycopg.connect(DATABASE_URL) as conn:  # approved writes change products; restore the seed
        seed(conn)


async def propose(api, turns):
    app.state.llm = FakeLLM(turns)
    sid = (await api.post("/sessions")).json()["id"]
    await api.post(f"/sessions/{sid}/messages", json={"content": "raise the price of product 1"})
    events = parse_sse((await api.get(f"/sessions/{sid}/stream")).text)
    return sid, events


PROPOSAL = tool_turn(("propose_price_update", {"product_id": 1, "new_price": 99.5}))


async def test_proposal_pauses_the_session(hitl):
    before = product()
    sid, events = await propose(hitl, [PROPOSAL])
    assert [e for e, _ in events] == ["tool_call", "approval_required", "done"]
    approval = events[1][1]["approval"]
    assert approval["status"] == "pending" and approval["preview"]["new"] == 99.5
    session = (await hitl.get(f"/sessions/{sid}")).json()
    assert (
        session["status"] == "awaiting_approval"
        and session["pending_approval"]["id"] == approval["id"]
    )
    assert product() == before  # nothing written yet
    # A busy session refuses new messages.
    assert (await hitl.post(f"/sessions/{sid}/messages", json={"content": "x"})).status_code == 409


async def test_approve_applies_the_write_and_resumes(hitl):
    sid, events = await propose(hitl, [PROPOSAL, text_turn("Done, the price is now 99.50.")])
    aid = events[1][1]["approval"]["id"]
    r = await hitl.post(
        f"/approvals/{aid}", json={"decision": "approve"}, headers={"x-user": "ann"}
    )
    assert r.status_code == 200 and r.json()["decided_by"] == "user:ann"
    assert float(product()[0]) == 99.5

    resumed = parse_sse((await hitl.get(f"/sessions/{sid}/stream")).text)
    assert [e for e, _ in resumed] == ["thinking", "token", "done"]
    messages = (await hitl.get(f"/sessions/{sid}")).json()["messages"]
    result = messages[2]["content"][0]
    assert (
        result["tool_use_id"] == "t0" and "applied" in result["content"] and not result["is_error"]
    )

    # Double click / second tab.
    assert (await hitl.post(f"/approvals/{aid}", json={"decision": "reject"})).status_code == 409


async def test_reject_leaves_db_untouched_and_agent_is_told(hitl):
    before = product()
    sid, events = await propose(hitl, [PROPOSAL, text_turn("OK, I left the price unchanged.")])
    aid = events[1][1]["approval"]["id"]
    r = await hitl.post(f"/approvals/{aid}", json={"decision": "reject", "reason": "too expensive"})
    assert r.json()["status"] == "rejected"
    assert product() == before
    parse_sse((await hitl.get(f"/sessions/{sid}/stream")).text)
    result = (await hitl.get(f"/sessions/{sid}")).json()["messages"][2]["content"][0]
    assert "too expensive" in result["content"] and result["is_error"]


async def test_resume_survives_a_backend_restart(hitl):
    sid, events = await propose(hitl, [PROPOSAL])
    aid = events[1][1]["approval"]["id"]
    # "Restart": a fresh MCP connection and model client; only Postgres carries state.
    async with Client(mcp_server) as fresh:
        app.state.mcp = fresh
        app.state.llm = FakeLLM([text_turn("Applied.")])
        await hitl.post(f"/approvals/{aid}", json={"decision": "approve"})
        resumed = parse_sse((await hitl.get(f"/sessions/{sid}/stream")).text)
    assert [e for e, _ in resumed] == ["thinking", "token", "done"]
    assert (await hitl.get(f"/sessions/{sid}")).json()["status"] == "idle"


async def test_other_tool_calls_in_the_same_turn_are_not_run(hitl):
    turn = tool_turn(
        ("propose_price_update", {"product_id": 1, "new_price": 50}),
        ("propose_restock", {"product_id": 2, "quantity": 10}),
    )
    sid, events = await propose(hitl, [turn])
    assert [e for e, _ in events] == [
        "tool_call",
        "tool_call",
        "tool_result",
        "approval_required",
        "done",
    ]
    assert events[2][1]["is_error"]
    assert (await hitl.get(f"/approvals/{events[3][1]['approval']['id']}")).status_code in (
        404,
        405,
    )


async def test_stale_approval_expires(hitl):
    before = product()
    sid, events = await propose(hitl, [PROPOSAL])
    aid = events[1][1]["approval"]["id"]
    with psycopg.connect(DATABASE_URL) as conn:
        conn.execute(
            "UPDATE approvals SET created_at = now() - interval '25 hours' WHERE id = %s", (aid,)
        )
    assert (await hitl.post(f"/approvals/{aid}", json={"decision": "approve"})).status_code == 409
    assert (await store.get_approval(aid))["status"] == "expired"
    assert product() == before
    assert (await hitl.get(f"/sessions/{sid}")).json()["status"] == "idle"


async def test_unknown_approval_is_404(hitl):
    r = await hitl.post(
        "/approvals/00000000-0000-0000-0000-000000000000", json={"decision": "approve"}
    )
    assert r.status_code == 404
