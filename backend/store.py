"""Session persistence. The whole message history lives in Postgres, never only in memory."""

import os
from typing import Any
from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/shop")


async def connect() -> psycopg.AsyncConnection:
    return await psycopg.AsyncConnection.connect(
        DATABASE_URL, autocommit=True, row_factory=dict_row
    )


async def create_session() -> UUID:
    async with await connect() as conn:
        row = await (
            await conn.execute("INSERT INTO sessions DEFAULT VALUES RETURNING id")
        ).fetchone()
    return row["id"]


async def get_session(session_id: UUID) -> dict[str, Any] | None:
    async with await connect() as conn:
        cur = await conn.execute("SELECT * FROM sessions WHERE id = %s", (session_id,))
        return await cur.fetchone()


async def add_user_message(session_id: UUID, content: str) -> bool:
    """Queue a message. False if the session is busy (running or awaiting approval)."""
    async with await connect() as conn:
        cur = await conn.execute(
            "UPDATE sessions SET messages = messages || %s, status = 'queued', updated_at = now() "
            "WHERE id = %s AND status = 'idle'",
            (Jsonb([{"role": "user", "content": content}]), session_id),
        )
        return cur.rowcount == 1


async def claim(session_id: UUID) -> list[dict] | None:
    """Atomically move a queued session to running, so two streams never run the same turn."""
    async with await connect() as conn:
        cur = await conn.execute(
            "UPDATE sessions SET status = 'running', updated_at = now() "
            "WHERE id = %s AND status = 'queued' RETURNING messages",
            (session_id,),
        )
        row = await cur.fetchone()
    return row["messages"] if row else None


async def save(session_id: UUID, messages: list[dict], status: str) -> None:
    async with await connect() as conn:
        await conn.execute(
            "UPDATE sessions SET messages = %s, status = %s, updated_at = now() WHERE id = %s",
            (Jsonb(messages), status, session_id),
        )
