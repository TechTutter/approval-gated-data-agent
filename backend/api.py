"""HTTP API: sessions, messages and the SSE stream of agent events."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request
from fastapi.sse import EventSourceResponse, ServerSentEvent
from mcp import Client
from pydantic import BaseModel

from backend import store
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
    session = await store.get_session(session_id)
    if not session:
        raise HTTPException(404, "session not found")
    return session


@app.post("/sessions/{session_id}/messages", status_code=202)
async def post_message(session_id: UUID, body: MessageIn) -> dict:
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
    try:
        async for event in run(messages, request.app.state.mcp, request.app.state.llm):
            yield ServerSentEvent(event=event["type"], data=event)
    except Exception as e:  # surface model/MCP failures to the UI instead of a dead stream
        yield ServerSentEvent(event="error", data={"type": "error", "message": str(e)})
        yield ServerSentEvent(event="done", data={"type": "done"})
    finally:
        await store.save(session_id, messages, "idle")
