# approval-gated-data-agent

A data agent that answers questions over PostgreSQL through a custom MCP server and streams D3 dashboards to a React UI. Write actions pause the session until a human approves them, every tool call is audited, and answer quality is evaluated in CI.

Work in progress.

## Run locally

```sh
cp .env.example .env
make up      # Postgres 16 in Docker
```
