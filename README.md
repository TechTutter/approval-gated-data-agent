# approval-gated-data-agent

A data agent that answers questions over PostgreSQL through a custom MCP server and streams D3 dashboards to a React UI. Write actions pause the session until a human approves them, every tool call is audited, and answer quality is evaluated in CI.

Work in progress.

## Run locally

```sh
cp .env.example .env   # defaults to a local Ollama model, no API costs
ollama pull qwen3:8b
make up                # Postgres 16 in Docker
make seed              # deterministic e-commerce dataset
make ask Q="Which 3 categories had the highest revenue in 2025?"
```

The agent uses the Anthropic SDK. Locally it points at Ollama's Anthropic-compatible
endpoint (`ANTHROPIC_BASE_URL`); for Claude, unset the base URL and set a real
`ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`.
