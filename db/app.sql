-- Application state, owned by the backend. Not visible to agent_ro.
CREATE TABLE IF NOT EXISTS sessions (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    status     text NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'queued', 'running', 'awaiting_approval')),
    messages   jsonb NOT NULL DEFAULT '[]',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS approvals (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id  uuid NOT NULL REFERENCES sessions (id),
    tool_use_id text NOT NULL,
    tool        text NOT NULL,
    args        jsonb NOT NULL,
    preview     jsonb NOT NULL,
    status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    decided_by  text,
    decided_at  timestamptz,
    reason      text
);

CREATE TABLE IF NOT EXISTS audit_log (
    id             bigserial PRIMARY KEY,
    session_id     uuid REFERENCES sessions (id),
    ts             timestamptz NOT NULL DEFAULT now(),
    actor          text NOT NULL,
    tool           text NOT NULL,
    args           jsonb NOT NULL,
    result_summary text NOT NULL,
    status         text NOT NULL CHECK (status IN ('ok', 'error', 'approved', 'rejected', 'expired')),
    duration_ms    integer NOT NULL,
    approval_id    uuid REFERENCES approvals (id)
);
CREATE INDEX IF NOT EXISTS audit_log_session ON audit_log (session_id, ts);
