import sys

import psycopg
import pytest
from mcp import Client, StdioServerParameters
from mcp.server.mcpserver.exceptions import ToolError

from mcp_server.server import (
    ROW_CAP,
    describe_table,
    guard_sql,
    list_tables,
    propose_price_update,
    propose_restock,
    run_query,
)
from tests.conftest import role_url


@pytest.mark.parametrize(
    "sql",
    [
        "DELETE FROM products",
        "SELECT 1; DROP TABLE products",
        "UPDATE products SET price = 0",
        "WITH x AS (DELETE FROM products RETURNING *) SELECT * FROM x",
        "SELECT * INTO stolen FROM customers",
        "not sql at all (",
    ],
)
def test_guard_rejects_non_select(sql):
    with pytest.raises(ToolError):
        guard_sql(sql)


@pytest.mark.parametrize(
    ("sql", "limit"),
    [
        ("SELECT * FROM orders", f"LIMIT {ROW_CAP}"),
        ("SELECT * FROM orders LIMIT 5000", f"LIMIT {ROW_CAP}"),
        ("SELECT * FROM orders LIMIT 10", "LIMIT 10"),
        ("SELECT 1 UNION SELECT 2", f"LIMIT {ROW_CAP}"),
    ],
)
def test_guard_caps_limit(sql, limit):
    assert guard_sql(sql).endswith(limit)


def test_run_query_enforces_row_cap(seeded):
    result = run_query("SELECT * FROM order_items")
    assert len(result["rows"]) == ROW_CAP and result["truncated"]


def test_run_query_returns_json_friendly_rows(seeded):
    result = run_query(
        "SELECT p.id, p.price, o.created_at FROM products p, orders o WHERE o.id = 1 LIMIT 1"
    )
    assert result["columns"] == ["id", "price", "created_at"]
    assert all(isinstance(v, int | float | str) for v in result["rows"][0])


def test_connection_is_read_only_even_without_guard(seeded):
    # Superuser-like privileges aside, the session itself refuses writes.
    with psycopg.connect(
        role_url("agent_ro"), options="-c default_transaction_read_only=on"
    ) as conn:
        with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
            conn.execute("CREATE TEMP TABLE t (x int)")


def test_schema_tools(seeded):
    tables = {t["table"]: t["rows"] for t in list_tables()["tables"]}
    assert tables["orders"] == 5000 and set(tables) == {
        "customers",
        "products",
        "orders",
        "order_items",
        "returns",
    }
    fks = describe_table("order_items")["foreign_keys"]
    assert {"column": "product_id", "references": "products.id"} in fks
    with pytest.raises(ToolError):
        describe_table("pg_authid")


async def test_stdio_roundtrip(seeded):
    params = StdioServerParameters(command=sys.executable, args=["-m", "mcp_server.server"])
    async with Client(params) as client:
        names = {t.name for t in (await client.list_tools()).tools}
        assert {"list_tables", "describe_table", "run_query"} <= names
        tools = (await client.list_tools()).tools
        assert all(t.annotations and t.annotations.read_only_hint for t in tools)
        assert [p.name for p in (await client.list_prompts()).prompts] == ["monthly_report"]
        bad = await client.call_tool("run_query", {"sql": "DELETE FROM orders"})
        assert bad.is_error and "only SELECT" in bad.content[0].text
        typo = await client.call_tool("run_query", {"sql": "SELECT nope FROM orders"})
        assert typo.is_error and 'column "nope" does not exist' in typo.content[0].text


def test_proposals_only_preview(seeded):
    before = run_query(
        "SELECT md5(string_agg(id || ':' || price || ':' || stock, ',' ORDER BY id)) FROM products"
    )
    price = propose_price_update(1, 9.99)
    stock = propose_restock(1, 25)
    assert price["new"] == 9.99 and price["old"] != 9.99
    assert stock["new"] == stock["old"] + 25
    assert (
        run_query(
            "SELECT md5(string_agg(id || ':' || price || ':' || stock, ',' ORDER BY id)) FROM products"
        )
        == before
    )


@pytest.mark.parametrize(
    ("tool", "args"),
    [(propose_price_update, (1, 0)), (propose_restock, (1, -5)), (propose_restock, (99999, 5))],
)
def test_proposals_validate(seeded, tool, args):
    with pytest.raises(ToolError):
        tool(*args)
