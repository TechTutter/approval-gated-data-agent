import pytest

from backend.dashboard import render
from tests.test_agent import collect, text_turn, tool_turn

SPEC = {
    "title": "Revenue",
    "widgets": [
        {"type": "kpi", "label": "Total", "value": 1000, "delta": 0.1, "source": 0},
        {
            "type": "bar",
            "title": "By month",
            "x": "month",
            "y": "revenue",
            "data": [{"month": 1, "revenue": 5}],
            "source": 0,
        },
        {"type": "table", "columns": ["a", "b"], "rows": [[1, 2]]},
    ],
    "sources": ["SELECT 1"],
}


def test_valid_spec_renders():
    text, is_error, spec = render(SPEC)
    assert not is_error and spec["widgets"][1]["type"] == "bar"


@pytest.mark.parametrize(
    "broken",
    [
        {**SPEC, "widgets": []},
        {**SPEC, "widgets": [{"type": "pie", "title": "x"}]},
        {
            **SPEC,
            "widgets": [{"type": "line", "title": "t", "x": "m", "y": "r", "data": [{"m": 1}]}],
        },
        {**SPEC, "widgets": [{"type": "table", "columns": ["a"], "rows": [[1, 2]]}]},
        {**SPEC, "widgets": [{"type": "kpi", "label": "l", "value": 1, "source": 3}]},
        {**SPEC, "widgets": [{"type": "bar", "title": "t", "x": "m", "y": "r", "data": []}]},
        {**SPEC, "widgets": [{"type": "table", "columns": ["a"], "rows": []}]},
    ],
)
def test_invalid_spec_goes_back_to_model(broken):
    text, is_error, spec = render(broken)
    assert is_error and spec is None and "invalid dashboard spec" in text


async def test_loop_emits_dashboard_event(seeded, monkeypatch):
    events, _ = await collect(
        [tool_turn(("render_dashboard", SPEC)), text_turn("here")], monkeypatch
    )
    assert [e["type"] for e in events][:3] == ["tool_call", "dashboard", "tool_result"]
    assert events[1]["spec"]["title"] == "Revenue"


def test_tool_schema_is_flat_and_example_is_valid():
    import json

    from backend.dashboard import EXAMPLE, TOOL

    assert "$ref" not in json.dumps(TOOL["input_schema"]) and "$defs" not in TOOL["input_schema"]
    assert not render(json.loads(EXAMPLE))[1]
