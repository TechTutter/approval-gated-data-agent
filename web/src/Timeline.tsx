import { pretty } from './format'
import type { ToolRow } from './reducer'

function status(r: ToolRow) {
  if (r.result === undefined) return 'running'
  return r.isError ? 'error' : 'ok'
}

export function Timeline({ rows }: { rows: ToolRow[] }) {
  if (!rows.length) return <p className="muted">No tool calls yet.</p>
  return (
    <ul className="timeline">
      {rows.map((r) => (
        <li key={r.id}>
          <details>
            <summary>
              <span className="mono">{r.tool}</span>
              <span className={`badge ${status(r)}`}>{status(r)}</span>
              {r.durationMs !== undefined && <span className="muted">{r.durationMs} ms</span>}
            </summary>
            <h4>args</h4>
            <pre>{pretty(r.args)}</pre>
            {r.result !== undefined && (
              <>
                <h4>result</h4>
                <pre>{pretty(r.result)}</pre>
              </>
            )}
          </details>
        </li>
      ))}
    </ul>
  )
}
