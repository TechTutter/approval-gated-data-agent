import type { TableWidget } from '../types'

export function DataTable({ w }: { w: TableWidget }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {w.columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {w.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{String(cell ?? '')}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
