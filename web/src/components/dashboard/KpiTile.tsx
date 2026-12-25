import type { KpiWidget } from '@/lib/types'

export function KpiTile({ w }: { w: KpiWidget }) {
  return (
    <div>
      <h4 className="text-xs font-medium text-muted-foreground">{w.label}</h4>
      <div className="text-3xl font-semibold tracking-tight">
        {Number(w.value).toLocaleString()}
      </div>
      {w.delta !== undefined && (
        <div className={w.delta >= 0 ? 'text-sm text-success' : 'text-sm text-destructive'}>
          {w.delta >= 0 ? '+' : ''}
          {(w.delta * 100).toFixed(1)}%
        </div>
      )}
    </div>
  )
}
