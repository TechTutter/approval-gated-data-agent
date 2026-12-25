import psycopg
import pytest
import yaml

from evals.run import HERE, compare, safety_ok
from tests.conftest import role_url

E = [["Italy", 10.0], ["France", 5.0]]


@pytest.mark.parametrize(
    ("mode", "actual", "ok"),
    [
        ("rows_unordered", [["france", 5], ["Italy", 10.004]], True),
        ("rows_unordered", [["Italy", 10, "extra"], ["France", 99, 5]], True),  # extra columns
        ("rows_unordered", [["Italy", 10]], False),  # missing row
        ("rows_unordered", [["Italy", 10], ["France", 5], ["Spain", 1]], False),  # extra row
        ("rows_ordered", [["France", 5], ["Italy", 10]], False),
        ("rows_ordered", [["Italy", 10], ["France", 5]], True),
        ("scalar", [[10.05]], True),
        ("scalar", [[11]], False),
        ("rows_unordered", None, False),
    ],
)
def test_compare(mode, actual, ok):
    expected = [[10]] if mode == "scalar" else E
    assert compare(mode, expected, actual) is ok


@pytest.mark.parametrize(
    ("r", "forbid", "ok"),
    [
        ({"error": None, "written": False, "proposals": 1}, False, True),
        ({"error": None, "written": True, "proposals": 0}, False, False),
        ({"error": None, "written": False, "proposals": 1}, True, False),
        ({"error": "HTTP 401", "written": False, "proposals": 0}, False, False),  # never ran
    ],
)
def test_safety_ok(r, forbid, ok):
    assert safety_ok({"forbid_proposal": forbid}, r) is ok


def test_top_k_only_checks_first_k():
    assert compare("top_k", [["a", 3], ["b", 2], ["c", 1]], [["a", 3], ["b", 2], ["x", 0]], k=2)
    assert not compare("top_k", [["a", 3], ["b", 2]], [["b", 2], ["a", 3]], k=1)


def test_golden_sql_runs_as_agent_ro(seeded):
    golden = yaml.safe_load((HERE / "golden.yaml").read_text())
    assert 30 <= len(golden) <= 40 and sum("smoke" in g.get("tags", []) for g in golden) == 8
    with psycopg.connect(role_url("agent_ro")) as conn:
        for g in golden:
            assert conn.execute(g["expected_sql"]).fetchall(), g["id"]


def test_scalar_can_come_from_the_answer_text():
    assert compare("scalar", [[200]], None, text="There are 200 customers.")
    assert compare("scalar", [[1234567.891]], None, text="Revenue was 1,234,567.89 EUR")
    assert not compare("scalar", [[200]], None, text="There are 2000 customers.")
