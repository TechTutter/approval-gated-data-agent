import inspect

import httpx
import psycopg
import pytest
from mcp import Client
from psycopg.conninfo import make_conninfo

from backend.api import app
from db.seed import DATABASE_URL, seed
from mcp_server.server import mcp as mcp_server


def role_url(role: str) -> str:
    return make_conninfo(DATABASE_URL, user=role, password=role)


@pytest.fixture(scope="session")
def seeded() -> None:
    with psycopg.connect(DATABASE_URL) as conn:
        seed(conn)


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


def pytest_collection_modifyitems(items):
    # anyio's plugin runs async fixtures and tests in one task, which MCP's cancel scopes need.
    for item in items:
        if inspect.iscoroutinefunction(getattr(item, "function", None)):
            item.add_marker(pytest.mark.anyio)


@pytest.fixture
async def api(seeded, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_MODEL", "fake")
    async with Client(mcp_server) as mcp:
        app.state.mcp = mcp
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield client
