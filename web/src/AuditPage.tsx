import { useEffect, useState } from 'react'
import { getAudit } from './api'
import { pretty } from './format'
import type { AuditRow } from './types'

const COLUMNS = [
  'ts',
  'actor',
  'tool',
  'status',
  'duration_ms',
  'approval_id',
  'result_summary',
  'args',
]

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  if (!rows.length) return <p className="muted">No tool calls recorded.</p>
  return (
    <table>
      <thead>
        <tr>
          {COLUMNS.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{r.ts}</td>
            <td>{r.actor}</td>
            <td className="mono">{r.tool}</td>
            <td>{r.status}</td>
            <td>{r.duration_ms}</td>
            <td className="mono">{r.approval_id}</td>
            <td>{r.result_summary}</td>
            <td>
              <details>
                <summary>args</summary>
                <pre>{pretty(r.args)}</pre>
              </details>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function AuditPage({ id }: { id: string }) {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getAudit(id)
      .then(setRows)
      .catch((e: Error) => setError(e.message))
  }, [id])

  return (
    <section className="audit">
      <h2>Audit log</h2>
      {error && <p className="badge error">{error}</p>}
      {rows && <AuditTable rows={rows} />}
      {!rows && !error && <p className="muted">Loading...</p>}
    </section>
  )
}
