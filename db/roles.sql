-- agent_ro: what the MCP server connects as. agent_writer: used by the backend only after approval.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'agent_ro') THEN
        CREATE ROLE agent_ro LOGIN PASSWORD 'agent_ro';
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'agent_writer') THEN
        CREATE ROLE agent_writer LOGIN PASSWORD 'agent_writer';
    END IF;
END
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM agent_ro, agent_writer;
GRANT USAGE ON SCHEMA public TO agent_ro, agent_writer;
GRANT SELECT ON customers, products, orders, order_items, returns TO agent_ro;
-- UPDATE ... WHERE id = ... needs SELECT on the columns it reads.
GRANT SELECT, UPDATE (price, stock) ON products TO agent_writer;
