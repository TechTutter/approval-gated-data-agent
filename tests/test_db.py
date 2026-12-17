import psycopg
import pytest

from db.seed import DATABASE_URL, seed
from tests.conftest import role_url

CHECKSUM = (
    "SELECT md5(string_agg(id || ':' || price || ':' || stock, ',' ORDER BY id)) FROM products"
)


def test_seed_is_idempotent(seeded):
    with psycopg.connect(DATABASE_URL) as conn:
        first = conn.execute(CHECKSUM).fetchone()
        seed(conn)
        assert conn.execute(CHECKSUM).fetchone() == first
        assert conn.execute("SELECT count(*) FROM orders").fetchone()[0] == 5000


def test_agent_ro_cannot_write(seeded):
    with psycopg.connect(role_url("agent_ro")) as conn:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            conn.execute("UPDATE products SET price = 0 WHERE id = 1")


def test_agent_writer_only_updates_products(seeded):
    with psycopg.connect(role_url("agent_writer")) as conn:
        with conn.transaction(force_rollback=True):
            conn.execute("UPDATE products SET price = price WHERE id = 1")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            conn.execute("DELETE FROM products WHERE id = 1")
    with psycopg.connect(role_url("agent_writer")) as conn:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            conn.execute("UPDATE customers SET name = 'x' WHERE id = 1")
