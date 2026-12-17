"""HTTP API: sessions, messages and the SSE stream of agent events."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Literal
from uuid import UUID

import anyio
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.sse import EventSourceResponse, ServerSentEvent
from mcp import Client
from pydantic import BaseModel

from backend import audit, store
from backend.agent import mcp_server_params, run


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with Client(mcp_server_params()) as mcp:
        app.state.mcp = mcp
        app.state.llm = None  # default AsyncAnthropic client; tests swap in a fake
        yield


app = FastAPI(lifespan=lifespan)


class MessageIn(BaseModel):
    content: str


@app.post("/sessions", status_code=201)
async def create_session() -> dict:
    return {"id": await store.create_session()}


@app.get("/sessions/{session_id}")
async def get_session(session_id: UUID) -> dict:
    await store.expire_stale(session_id)
    session = await store.get_session(session_id)
    if not session:
        raise HTTPException(404, "session not found")
    return session


@app.post("/sessions/{session_id}/messages", status_code=202)
async def post_message(session_id: UUID, body: MessageIn) -> dict:
    await store.expire_stale(session_id)
    if not await store.get_session(session_id):
        raise HTTPException(404, "session not found")
    if not await store.add_user_message(session_id, body.content):
        raise HTTPException(409, "session is busy")
    return {"status": "queued"}


@app.get("/sessions/{session_id}/stream", response_class=EventSourceResponse)
async def stream(session_id: UUID, request: Request) -> AsyncIterator[ServerSentEvent]:
    messages = await store.claim(session_id)
    if messages is None:  # nothing queued, or another stream already runs this turn
        yield ServerSentEvent(event="done", data={"type": "done"})
        return
    proposal = None
    try:
        async for event in run(messages, request.app.state.mcp, request.app.state.llm, session_id):
            if event["type"] == "approval_required":
                proposal = event  # announced only once it is persisted, below
            elif not (event["type"] == "done" and proposal):
                yield ServerSentEvent(event=event["type"], data=event)
    except Exception as e:  # surface model/MCP failures to the UI instead of a dead stream
        proposal = None
        yield ServerSentEvent(event="error", data={"type": "error", "message": str(e)})
        yield ServerSentEvent(event="done", data={"type": "done"})
    finally:
        if not proposal:
            # The client closes the stream on `done`, which cancels this generator: shield the
            # save or the history is lost and the session stays 'running'.
            with anyio.CancelScope(shield=True):
                await store.save(session_id, messages, "idle")
    if proposal:
        approval = await store.pause(session_id, messages, proposal)
        yield ServerSentEvent(
            event="approval_required", data={"type": "approval_required", "approval": approval}
        )
        yield ServerSentEvent(event="done", data={"type": "done"})


@app.get("/sessions/{session_id}/audit")
async def get_audit(session_id: UUID) -> list[dict]:
    return await audit.for_session(session_id)


class DecisionIn(BaseModel):
    decision: Literal["approve", "reject"]
    reason: str | None = None


@app.post("/approvals/{approval_id}")
async def decide(approval_id: UUID, body: DecisionIn, x_user: str = Header("demo")) -> dict:
    try:
        approval = await store.decide(
            approval_id, body.decision == "approve", f"user:{x_user}", body.reason
        )
    except store.Conflict as e:
        raise HTTPException(409, str(e)) from e
    if not approval:
        raise HTTPException(404, "approval not found")
    return approval
