import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/utils/cn'
import type { DashboardSpec, Widget } from '@/lib/types'
import { BarChart } from './BarChart'
import { DataTable } from './DataTable'
import { KpiTile } from './KpiTile'
import { LineChart } from './LineChart'

function Body({ w }: { w: Widget }) {
  // Specs replayed from history predate the backend's non-empty check; d3 draws NaN axes on [].
  if (w.type === 'table' ? !w.rows.length : w.type !== 'kpi' && !w.data.length)
    return <p className="py-6 text-center text-xs text-muted-foreground">No data</p>
  switch (w.type) {
    case 'kpi':
      return <KpiTile w={w} />
    case 'bar':
      return <BarChart w={w} />
    case 'line':
      return <LineChart w={w} />
    case 'table':
      return <DataTable w={w} />
  }
}

function WidgetFrame({ w, sql }: { w: Widget; sql?: string }) {
  const [open, setOpen] = useState(false)
  const title = w.type === 'kpi' ? undefined : w.title
  return (
    <Card className={cn('min-w-0 gap-2 py-3 shadow-none', w.type !== 'kpi' && 'col-span-full')}>
      {title && (
        <CardHeader className="px-4">
          <CardTitle className="text-sm">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className="px-4">
        <Body w={w} />
        {sql && (
          <>
            <button
              className="mt-2 text-xs text-primary hover:underline"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? 'Hide' : 'Show'} based on
            </button>
            {open && (
              <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
                {sql}
              </pre>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

export function Dashboard({ spec }: { spec: DashboardSpec }) {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>{spec.title}</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3 px-4">
        {spec.widgets.map((w, i) => (
          <WidgetFrame
            key={i}
            w={w}
            sql={w.source === undefined ? undefined : spec.sources[w.source]}
          />
        ))}
      </CardContent>
    </Card>
  )
}
