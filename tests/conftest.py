import inspect

import psycopg
import pytest
from psycopg.conninfo import make_conninfo

from db.seed import DATABASE_URL, seed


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
