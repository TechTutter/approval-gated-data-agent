"""Session persistence. The whole message history lives in Postgres, never only in memory."""

import contextlib
from typing import Any
from uuid import UUID

import psycopg
from psycopg.types.json import Jsonb

from backend import audit
from backend.db import connect

# shortcut: longer than any healthy run on a slow local model; lower it with a heartbeat if needed.
STALE_RUN = "30 minutes"


async def create_session() -> UUID:
    async with await connect() as conn:
        row = await (
            await conn.execute("INSERT INTO sessions DEFAULT VALUES RETURNING id")
        ).fetchone()
    assert row
    return row["id"]


async def get_session(session_id: UUID) -> dict[str, Any] | None:
    async with await connect() as conn:
        cur = await conn.execute(
            "SELECT s.*, (SELECT to_jsonb(a) FROM approvals a WHERE a.session_id = s.id "
            "AND a.status = 'pending') AS pending_approval FROM sessions s WHERE s.id = %s",
            (session_id,),
        )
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
    """Atomically move a queued session to running, so two streams never run the same turn.

    A run that died with its process (crash, restart, hung model) stays 'running'; after
    STALE_RUN without updates it can be claimed again from the last persisted history.
    """
    async with await connect() as conn:
        cur = await conn.execute(
            "UPDATE sessions SET status = 'running', updated_at = now() WHERE id = %s "
            "AND (status = 'queued' OR (status = 'running' AND updated_at < now() - %s::interval)) "
            "RETURNING messages",
            (session_id, STALE_RUN),
        )
        row = await cur.fetchone()
    return row["messages"] if row else None


async def save(session_id: UUID, messages: list[dict], status: str) -> None:
    async with await connect() as conn:
        await conn.execute(
            "UPDATE sessions SET messages = %s, status = %s, updated_at = now() WHERE id = %s",
            (Jsonb(messages), status, session_id),
        )


APPROVAL_TTL = "24 hours"
# The only writes that exist. Keyed by proposal tool; values come from the approved args.
WRITES = {
    "propose_price_update": (
        "UPDATE products SET price = %(new_price)s WHERE id = %(product_id)s RETURNING name, price"
    ),
    "propose_restock": (
        "UPDATE products SET stock = stock + %(quantity)s WHERE id = %(product_id)s RETURNING name, stock"
    ),
}


class Conflict(Exception):
    pass


def resolve(messages: list[dict], tool_use_id: str, text: str, is_error: bool) -> None:
    """Give the paused tool_use its result: the last message holds that turn's other results."""
    messages[-1]["content"].append(
        {"type": "tool_result", "tool_use_id": tool_use_id, "content": text, "is_error": is_error}
    )


async def pause(session_id: UUID, messages: list[dict], proposal: dict) -> dict:
    """Persist history, the pending approval and the session status in one transaction."""
    async with await connect() as conn, conn.transaction():
        await conn.execute(
            "UPDATE sessions SET messages = %s, status = 'awaiting_approval', updated_at = now() WHERE id = %s",
            (Jsonb(messages), session_id),
        )
        cur = await conn.execute(
            "INSERT INTO approvals (session_id, tool_use_id, tool, args, preview) "
            "VALUES (%s, %s, %s, %s, %s) RETURNING *",
            (
                session_id,
                proposal["tool_use_id"],
                proposal["tool"],
                Jsonb(proposal["args"]),
                Jsonb(proposal["preview"]),
            ),
        )
        approval = await cur.fetchone()
        assert approval
        return approval


async def _lock(
    conn: psycopg.AsyncConnection[dict[str, Any]], approval_id: UUID
) -> tuple[dict, list[dict]] | None:
    cur = await conn.execute(
        "SELECT a.*, a.created_at < now() - %s::interval AS stale, s.messages "
        "FROM approvals a JOIN sessions s ON s.id = a.session_id WHERE a.id = %s FOR UPDATE",
        (APPROVAL_TTL, approval_id),
    )
    row = await cur.fetchone()
    return (row, row.pop("messages")) if row else None


async def _close(
    conn, approval: dict, messages: list[dict], status: str, text: str, **decision
) -> dict:
    """Record and audit the decision, and hand the paused tool_use its result."""
    resolve(messages, approval["tool_use_id"], text, is_error=status != "approved")
    await audit.record(
        conn,
        session_id=approval["session_id"],
        actor=decision.get("actor", "system"),
        tool=approval["tool"],
        args=approval["args"],
        summary=text,
        status=status,
        duration_ms=0,
        approval_id=approval["id"],
    )
    await conn.execute(
        "UPDATE sessions SET messages = %s, status = %s, updated_at = now() WHERE id = %s",
        (Jsonb(messages), "idle" if status == "expired" else "queued", approval["session_id"]),
    )
    cur = await conn.execute(
        "UPDATE approvals SET status = %s, decided_by = %s, decided_at = now(), reason = %s "
        "WHERE id = %s RETURNING *",
        (status, decision.get("actor"), decision.get("reason"), approval["id"]),
    )
    return await cur.fetchone()


async def decide(approval_id: UUID, approve: bool, actor: str, reason: str | None) -> dict | None:
    """Apply or reject a pending proposal and queue the session to resume. None if not found."""
    async with await connect() as conn:
        async with conn.transaction():
            locked = await _lock(conn, approval_id)
            if not locked:
                return None
            approval, messages = locked
            if approval["status"] == "pending" and approval["stale"]:
                text = "The proposal expired without a decision. Nothing was changed."
                approval = await _close(conn, approval, messages, "expired", text)
            elif approval["status"] == "pending":
                if approve:
                    # Same transaction, narrower privileges: the DB, not this code, limits the write.
                    await conn.execute("SET LOCAL ROLE agent_writer")
                    row = await (
                        await conn.execute(WRITES[approval["tool"]], approval["args"])
                    ).fetchone()
                    assert row, "product vanished after the proposal"
                    await conn.execute("RESET ROLE")
                    field, value = list(row.items())[1]
                    text = (
                        f"Approved by {actor} and applied: {field} of {row['name']} is now {value}."
                    )
                else:
                    text = f"Rejected by {actor}{f': {reason}' if reason else ''}. Nothing was changed."
                status = "approved" if approve else "rejected"
                return await _close(
                    conn, approval, messages, status, text, actor=actor, reason=reason
                )
    # Raised outside the transaction so an expiry found here is still committed.
    raise Conflict(f"approval {approval['status']}")


async def expire_stale(session_id: UUID) -> None:
    """Expiry is checked on read: close a session's pending approval once it is older than the TTL."""
    async with await connect() as conn, conn.transaction():
        cur = await conn.execute(
            "SELECT id FROM approvals WHERE session_id = %s AND status = 'pending' "
            "AND created_at < now() - %s::interval",
            (session_id, APPROVAL_TTL),
        )
        stale = await cur.fetchone()
    if stale:
        with contextlib.suppress(Conflict):  # decide() expires it
            await decide(stale["id"], approve=False, actor="system", reason=None)


async def get_approval(approval_id: UUID) -> dict | None:
    async with await connect() as conn:
        return await (
            await conn.execute("SELECT * FROM approvals WHERE id = %s", (approval_id,))
        ).fetchone()
