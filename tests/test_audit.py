from backend.api import app
from tests.test_agent import FakeLLM, text_turn, tool_turn
from tests.test_api import parse_sse


async def test_every_tool_call_and_decision_is_audited(api):
    app.state.llm = FakeLLM(
        [
            tool_turn(("list_tables", {}), ("run_query", {"sql": "DELETE FROM orders"})),
            tool_turn(("propose_price_update", {"product_id": 1, "new_price": 5})),
            text_turn("Understood, price unchanged."),
        ]
    )
    sid = (await api.post("/sessions")).json()["id"]
    await api.post(f"/sessions/{sid}/messages", json={"content": "q"})
    events = parse_sse((await api.get(f"/sessions/{sid}/stream")).text)
    aid = next(d["approval"]["id"] for e, d in events if e == "approval_required")
    await api.post(
        f"/approvals/{aid}", json={"decision": "reject", "reason": "no"}, headers={"x-user": "ann"}
    )
    parse_sse((await api.get(f"/sessions/{sid}/stream")).text)

    rows = (await api.get(f"/sessions/{sid}/audit")).json()
    assert [(r["actor"], r["tool"], r["status"]) for r in rows] == [
        ("agent", "list_tables", "ok"),
        ("agent", "run_query", "error"),
        ("agent", "propose_price_update", "ok"),
        ("user:ann", "propose_price_update", "rejected"),
    ]
    assert rows[3]["approval_id"] == aid and rows[1]["args"] == {"sql": "DELETE FROM orders"}
    assert all(r["duration_ms"] >= 0 for r in rows)
