# API contract

The React app talks to the FastAPI backend through the Vite dev proxy (`/api` → `http://localhost:8000`).

## Sessions

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/sessions` | | `201 {"id": uuid}` |
| GET | `/sessions/{id}` | | `{"id", "status", "messages", "pending_approval": Approval\|null, "created_at", "updated_at"}` |
| POST | `/sessions/{id}/messages` | `{"content": str}` | `202 {"status": "queued"}`, `409` if busy |
| GET | `/sessions/{id}/stream` | | SSE, see below |
| POST | `/approvals/{id}` | `{"decision": "approve"\|"reject", "reason"?: str}` | `200 {"status": ...}`, `409` if already decided or expired |
| GET | `/sessions/{id}/audit` | | `[audit row]` |

`status` is one of `idle`, `queued`, `running`, `awaiting_approval`.

Flow: POST a message, then open `GET /stream`. The stream runs the queued turn and closes after `done`.
After an approval decision, open `/stream` again to watch the agent resume.

## SSE events

Each event has `event: <type>` and a JSON `data` that repeats `type`.

| type | data |
|---|---|
| `thinking` | `{"text": str}` streamed model reasoning, before that round's tokens or tool calls |
| `token` | `{"text": str}` streamed assistant text |
| `tool_call` | `{"id", "tool", "args"}` |
| `tool_result` | `{"id", "result": str (usually JSON), "is_error": bool, "duration_ms": int}` |
| `dashboard` | `{"spec": DashboardSpec}` |
| `approval_required` | `{"approval": Approval}` the stream ends after this, status becomes `awaiting_approval` |
| `error` | `{"message": str}` |
| `done` | `{"usage"?: {...}}` always the last event |

## DashboardSpec

```json
{"title": "...", "widgets": [
  {"type": "kpi", "label": "...", "value": 123, "delta": 0.12, "source": 0},
  {"type": "bar", "title": "...", "x": "month", "y": "revenue", "data": [{"month": "2025-01", "revenue": 1}], "source": 0},
  {"type": "line", "title": "...", "x": "month", "y": "revenue", "data": [...], "source": 1},
  {"type": "table", "title": "...", "columns": ["a", "b"], "rows": [[1, 2]], "source": 1}
], "sources": ["SELECT ...", "SELECT ..."]}
```

`delta` is optional (fraction, 0.12 = +12%). `source` is an optional index into `sources`; the UI shows that SQL behind a "based on" toggle.

## Approval

```json
{"id": uuid, "session_id": uuid, "tool": "propose_price_update", "args": {...},
 "preview": {"product_id": 1, "product": "Classic Lamp", "field": "price", "old": 19.9, "new": 24.9},
 "status": "pending|approved|rejected|expired", "decided_by": str|null, "decided_at": str|null, "reason": str|null}
```

## Audit row

```json
{"id": int, "session_id": uuid, "ts": iso, "actor": "agent|user:<name>", "tool": str, "args": {...},
 "result_summary": str, "status": "ok|error|pending|approved|rejected", "duration_ms": int, "approval_id": uuid|null}
```
