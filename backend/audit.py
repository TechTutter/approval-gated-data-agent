"""Audit log. Every agent tool call goes through `audited`; human decisions call `record` directly."""

import time
from collections.abc import Awaitable
from typing import Any
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb

from backend.db import connect

SUMMARY_CHARS = 500


async def record(
    conn: psycopg.AsyncConnection[Any],
    *,
    session_id: UUID | None,
    actor: str,
    tool: str,
    args: dict,
    summary: str,
    status: str,
    duration_ms: int,
    approval_id: UUID | None = None,
) -> None:
    await conn.execute(
        "INSERT INTO audit_log (session_id, actor, tool, args, result_summary, status, duration_ms, approval_id) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
        (
            session_id,
            actor,
            tool,
            Jsonb(args),
            summary[:SUMMARY_CHARS],
            status,
            duration_ms,
            approval_id,
        ),
    )


async def audited(session_id: UUID | None, tool: str, args: dict, call: Awaitable[tuple]) -> tuple:
    """Run an agent tool call and log it. `call` is a coroutine returning a tuple starting with (text, is_error)."""
    started = time.monotonic()
    result = await call  # the coroutine starts here, so the timing covers the whole call
    duration_ms = round((time.monotonic() - started) * 1000)
    async with await connect() as conn:
        await record(
            conn,
            session_id=session_id,
            actor="agent",
            tool=tool,
            args=args,
            summary=result[0],
            status="error" if result[1] else "ok",
            duration_ms=duration_ms,
        )
    return *result, duration_ms


async def for_session(session_id: UUID) -> list[dict]:
    async with await connect() as conn:
        cur = await conn.execute(
            "SELECT * FROM audit_log WHERE session_id = %s ORDER BY id", (session_id,)
        )
        return await cur.fetchall()
