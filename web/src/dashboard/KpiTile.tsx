import type { KpiWidget } from '../types'

export function KpiTile({ w }: { w: KpiWidget }) {
  return (
    <div>
      <h4>{w.label}</h4>
      <div className="kpi-value">{Number(w.value).toLocaleString()}</div>
      {w.delta !== undefined && (
        <div className={w.delta >= 0 ? 'up' : 'down'}>
          {w.delta >= 0 ? '+' : ''}
          {(w.delta * 100).toFixed(1)}%
        </div>
      )}
    </div>
  )
}
