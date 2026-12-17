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
