"""MCP server exposing read-only PostgreSQL tools. Connects as agent_ro."""

import os
from datetime import date, datetime
from decimal import Decimal
from typing import Any

import psycopg
import sqlglot
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from psycopg.conninfo import make_conninfo
from sqlglot import exp

ROW_CAP = 1000
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/shop")
# The DB enforces read-only and the timeout even if the SQL guard below is bypassed.
RO_URL = make_conninfo(
    os.environ.get("AGENT_RO_URL")
    or make_conninfo(DATABASE_URL, user="agent_ro", password="agent_ro"),
    options="-c default_transaction_read_only=on -c statement_timeout=5s",
)
WRITE_NODES = (
    exp.Insert,
    exp.Update,
    exp.Delete,
    exp.Merge,
    exp.Create,
    exp.Drop,
    exp.Alter,
    exp.Command,
    exp.Into,
)

mcp = MCPServer("postgres-shop")


def guard_sql(sql: str) -> str:
    """Accept a single SELECT (incl. CTEs and UNIONs) and cap its LIMIT at ROW_CAP."""
    try:
        statements = [s for s in sqlglot.parse(sql, read="postgres") if s is not None]
    except sqlglot.errors.ParseError as e:
        raise ToolError(f"could not parse SQL: {e}") from e
    if len(statements) != 1:
        raise ToolError("exactly one statement is allowed")
    tree = statements[0]
    if not isinstance(tree, exp.Query) or any(tree.find_all(*WRITE_NODES)):
        raise ToolError("only SELECT queries are allowed")
    limit = tree.args.get("limit")
    value = limit.expression if limit else None
    if not (isinstance(value, exp.Literal) and value.is_int and int(value.this) <= ROW_CAP):
        tree = tree.limit(ROW_CAP)
    return tree.sql(dialect="postgres")


def to_json(value: Any) -> Any:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime | date):
        return value.isoformat()
    return value


def fetch(sql: str, params: tuple = ()) -> dict:
    with psycopg.connect(RO_URL) as conn:
        try:
            cur = conn.execute(sql, params)
        except psycopg.Error as e:  # the model needs the DB's message to fix its SQL
            raise ToolError(f"{type(e).__name__}: {e}") from e
        columns = [c.name for c in cur.description or []]
        rows = [[to_json(v) for v in row] for row in cur.fetchmany(ROW_CAP)]
    return {"columns": columns, "rows": rows}


@mcp.tool()
def list_tables() -> dict:
    """List the tables you can query, with their row counts."""
    names = fetch(
        "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
        "WHERE n.nspname = 'public' AND c.relkind = 'r' AND has_table_privilege(c.oid, 'SELECT') ORDER BY 1"
    )["rows"]
    # An object, not a bare list: MCP would send a list as one text block per item.
    return {
        "tables": [
            {"table": name, "rows": fetch(f'SELECT count(*) FROM "{name}"')["rows"][0][0]}
            for (name,) in names
        ]
    }


@mcp.tool()
def describe_table(name: str) -> dict:
    """Columns, types and foreign keys of one table."""
    columns = fetch(
        "SELECT column_name, data_type, is_nullable FROM information_schema.columns "
        "WHERE table_schema = 'public' AND table_name = %s ORDER BY ordinal_position",
        (name,),
    )["rows"]
    if not columns:
        raise ToolError(f"unknown table: {name}")
    fks = fetch(
        "SELECT a.attname, c.confrelid::regclass::text, af.attname FROM pg_constraint c "
        "JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey) "
        "JOIN pg_attribute af ON af.attrelid = c.confrelid AND af.attnum = ANY (c.confkey) "
        "WHERE c.contype = 'f' AND c.conrelid = %s::regclass",
        (name,),
    )["rows"]
    return {
        "table": name,
        "columns": [{"name": n, "type": t, "nullable": nl == "YES"} for n, t, nl in columns],
        "foreign_keys": [{"column": c, "references": f"{t}.{rc}"} for c, t, rc in fks],
    }


@mcp.tool()
def run_query(sql: str) -> dict:
    """Run one read-only SELECT (PostgreSQL). Results are capped at 1000 rows; 5s timeout."""
    result = fetch(guard_sql(sql))
    result["truncated"] = len(result["rows"]) == ROW_CAP
    return result


def product(product_id: int) -> dict:
    rows = fetch("SELECT id, name, price, stock FROM products WHERE id = %s", (product_id,))["rows"]
    if not rows:
        raise ToolError(f"unknown product: {product_id}")
    return dict(zip(["id", "name", "price", "stock"], rows[0], strict=True))


# Proposals never write: they return a preview. The write happens in the backend, after a human approves.
@mcp.tool()
def propose_price_update(product_id: int, new_price: float) -> dict:
    """Propose a new price for a product. Nothing changes until a human approves the preview."""
    if new_price <= 0:
        raise ToolError("new_price must be positive")
    p = product(product_id)
    return {
        "product_id": p["id"],
        "product": p["name"],
        "field": "price",
        "old": p["price"],
        "new": round(new_price, 2),
    }


@mcp.tool()
def propose_restock(product_id: int, quantity: int) -> dict:
    """Propose adding stock to a product. Nothing changes until a human approves the preview."""
    if quantity <= 0:
        raise ToolError("quantity must be positive")
    p = product(product_id)
    return {
        "product_id": p["id"],
        "product": p["name"],
        "field": "stock",
        "old": p["stock"],
        "new": p["stock"] + quantity,
    }


if __name__ == "__main__":
    mcp.run()
