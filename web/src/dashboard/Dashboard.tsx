import { useState } from 'react'
import type { DashboardSpec, Widget } from '../types'
import { BarChart } from './BarChart'
import { DataTable } from './DataTable'
import { KpiTile } from './KpiTile'
import { LineChart } from './LineChart'

function Body({ w }: { w: Widget }) {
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
    <div className={`widget${w.type === 'kpi' ? '' : ' wide'}`}>
      {title && <h4>{title}</h4>}
      <Body w={w} />
      {sql && (
        <>
          <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide' : 'Show'} based on
          </button>
          {open && <pre>{sql}</pre>}
        </>
      )}
    </div>
  )
}

export function Dashboard({ spec }: { spec: DashboardSpec }) {
  return (
    <section className="dashboard">
      <h3>{spec.title}</h3>
      <div className="widgets">
        {spec.widgets.map((w, i) => (
          <WidgetFrame
            key={i}
            w={w}
            sql={w.source === undefined ? undefined : spec.sources[w.source]}
          />
        ))}
      </div>
    </section>
  )
}
