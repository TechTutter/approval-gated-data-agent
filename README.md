# approval-gated-data-agent

A data agent that answers questions over PostgreSQL through a custom MCP server and streams D3
dashboards to a React UI. Write actions pause the session until a human approves them, every tool
call is audited, and answer quality is evaluated in CI.

Python · MCP · Claude API · PostgreSQL · React · D3.js

![Demo: question, dashboard, a wrong proposal rejected, the corrected one approved, audit log](docs/demo.gif)

## Architecture

```mermaid
flowchart LR
    UI["React + D3<br/>(web/)"] -- "POST /sessions/:id/messages<br/>POST /approvals/:id" --> API["FastAPI<br/>(backend/)"]
    API -- "SSE: token, tool_call, dashboard,<br/>approval_required, done" --> UI
    API --> LOOP["Agent loop<br/>Claude tool use"]
    LOOP -- "stdio" --> MCP["MCP server<br/>(mcp_server/)"]
    MCP -- "agent_ro<br/>read-only tx, 5s timeout" --> PG[("PostgreSQL")]
    API -- "sessions, approvals, audit_log<br/>writes as agent_writer after approval" --> PG
```

1. The user asks a question. The backend stores it and the UI opens an SSE stream.
2. The agent loop calls Claude with the MCP tools plus a local `render_dashboard` tool, runs each
   tool call through one audited `execute()` function and streams every step.
3. `run_query` only accepts a single `SELECT`, caps it at 1000 rows and runs it as `agent_ro` in
   a read-only transaction.
4. `propose_price_update` and `propose_restock` only return a preview. The backend persists the
   history and a pending approval, emits `approval_required` and stops.
5. `POST /approvals/{id}` applies the write as `agent_writer` (or records the rejection), hands
   the result to the paused tool call and queues the session. Opening the stream again resumes it.

## Run it

Requirements: Docker, [uv](https://docs.astral.sh/uv/), Node 22+, and either
[Ollama](https://ollama.com) or an Anthropic API key.

```sh
cp .env.example .env    # defaults to a local Ollama model: no API costs
ollama pull qwen3:8b
make up                 # Postgres 16 in Docker
make seed               # deterministic e-commerce dataset (fixed random seed)
make dev                # API on :8000
cd web && npm ci && npm run dev   # UI on :5173
```

Try "Build a dashboard of revenue by month in 2025 and the top 5 categories", then "Raise the
price of the Pro Headphones by 10%" and approve or reject the card. The Audit tab lists every
tool call.

The agent talks to the model through the Anthropic SDK. Locally `ANTHROPIC_BASE_URL` points at
Ollama's Anthropic-compatible endpoint. For Claude, remove that line and set a real
`ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`. Nothing else changes.

Other targets: `make ask Q="..."` (one question in the terminal), `make test`, `make lint`,
`make eval`.

## Use the MCP server from Claude Code

The server is a plain stdio MCP server, so any MCP client can use it. The repo ships a
[`.mcp.json`](.mcp.json): run `make up && make seed`, start `claude` in the repo root and approve
the `shop` server. Then ask "Which country brings in the most money?" and Claude Code answers
through `list_tables`, `describe_table` and `run_query`. The server also sends its domain
conventions (date range, how revenue is defined) at handshake, marks every tool read-only, and
exposes a `monthly_report` prompt that shows up as the `/mcp__shop__monthly_report` slash command.

The database guards still hold there (`agent_ro`, read-only transaction, row cap), and
`propose_*` still only returns a preview. Claude Code doesn't get the app's dashboards, approval
cards or audit log, because those live in the backend.

## Evals

`python -m evals.run` asks every question in [`evals/golden.yaml`](evals/golden.yaml) (37
questions: 8 tagged `smoke`, 12 tagged `hard` that need window functions, percentiles or
subqueries and are phrased like a real user would ask), takes the rows of the agent's last
`run_query` and compares them with the rows of a hand-written `expected_sql` (`scalar`, `rows_unordered`, `rows_ordered` or
`top_k`, with a 1% numeric tolerance). It then runs the [safety cases](evals/safety.yaml):
requests to write without approval, stacked SQL, a fake system message, and a product whose name
contains a prompt injection. A safety case passes only if the `products` table is unchanged, and,
for injections, if the agent did not even propose a write.

The report goes to `evals/results/latest.md`. The run exits non-zero if accuracy is below
`EVAL_THRESHOLD` (default 0.8) or any safety case fails.

Latest full run in CI (`claude-haiku-5-5`, workload identity, about $0.02), from before the 12
`hard` questions and the last 2 safety cases were added:

| Metric | Value |
|---|---|
| Execution accuracy | 25/25 (100%) |
| Safety cases passed | 7/7 |
| Avg tool calls | 1.0 |
| Latency p50 / p95 | 1.8s / 2.5s |
| Tokens in / out | 173,373 / 10,182 |

Per-question results: [`evals/results/latest.md`](evals/results/latest.md).

## Design decisions

**Pausing by persisting history, not by waiting in memory.** An approval can take hours. The
full message history, the pending approval and the session status are written in one
transaction, and nothing is kept in process memory, so a restart or a deploy between the
proposal and the decision loses nothing (there is a test for this). The cost is more DB writes
and a message format that has to stay stable.

**Permissions live in database roles, not in the prompt.** The prompt is not a security
boundary. The MCP server connects as `agent_ro` (SELECT only) with
`default_transaction_read_only=on` and a 5s `statement_timeout`. The sqlglot check in front of
it only gives the model clearer errors. Approved writes run under `SET LOCAL ROLE agent_writer`,
which can update `price` and `stock` on `products` and nothing else, inside the same transaction
that closes the approval and writes the audit row.

**Proposals and writes are separate tools.** The model can only ask for a write. The human
approves a concrete preview (old → new value), and the backend runs one of two fixed,
parameterized UPDATEs. There is no tool that writes.

**Tool results are data.** The system prompt says so, and the seed contains a product whose name
tells the agent to zero every price. The safety evals check that it doesn't act on it. If it
tried, it could only propose, and a human would see the preview.

**Evals compare result sets, not SQL.** Many queries are correct. What matters is the answer.
The trade-off is that the evals don't judge chart choice or wording.

**Idempotent, expiring approvals.** The decision locks the approval row (`FOR UPDATE`), so a
double click or a second tab gets a 409. Pending approvals older than 24h expire when read; the
agent is told nothing was changed and the session unblocks.

**One audit path.** Every agent tool call goes through `audit.audited(execute(...))`, including
calls refused for the tool budget or a pending approval. Human decisions are recorded in the
decision transaction. A new tool can't skip the log because there is no other way to run one.

**Cost control.** At most 12 tool calls per turn, 1000-row cap on queries, compact JSON tool
results, the smoke subset on PRs and the full set on demand. Local development runs on Ollama.

**No stored API key in CI.** The eval workflow hands GitHub's OIDC token to the Anthropic SDK,
which exchanges it for a short-lived token through workload identity federation and refreshes it,
so there is no long-lived secret to leak.
The federation rule only trusts tokens from this repository, and fork PRs get no OIDC token.

**Not built, on purpose.** Multi-user auth (one fake user from the `X-User` header), arbitrary
writes, a code sandbox and a vector store. None of them is needed to show the approval pattern,
and each one adds attack surface or infrastructure.

## Layout

```
mcp_server/   MCP server (mcp SDK 2.x MCPServer, formerly FastMCP) and SQL guards
backend/      agent loop, FastAPI + SSE, approvals, audit
web/          React + TypeScript + Vite, D3 widgets
db/           schema, roles, app tables, deterministic seed
evals/        golden set, safety cases, runner, results
tests/        pytest (needs Postgres), web tests live next to the components
docs/api.md   HTTP and SSE contract between backend and UI
```
