import { max, scaleBand, scaleLinear } from 'd3'
import type { ChartWidget } from '@/lib/types'
import { Axes, ChartFrame } from './chart'
import { HEIGHT, MARGIN, num } from './chartUtils'

export function BarChart({ w }: { w: ChartWidget }) {
  return (
    <ChartFrame>
      {(width) => {
        const innerWidth = width - MARGIN.left - MARGIN.right
        const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom
        const labels = w.data.map((d) => String(d[w.x]))
        const x = scaleBand(labels, [0, innerWidth]).padding(0.2)
        const y = scaleLinear([0, max(w.data, (d) => num(d[w.y])) ?? 0], [innerHeight, 0]).nice()
        return (
          <>
            <Axes
              labels={labels}
              xPos={(l) => (x(l) ?? 0) + x.bandwidth() / 2}
              y={y}
              innerWidth={innerWidth}
            />
            <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
              {w.data.map((d, i) => (
                <rect
                  key={i}
                  fill="var(--primary)"
                  x={x(labels[i])}
                  y={y(num(d[w.y]))}
                  width={x.bandwidth()}
                  height={innerHeight - y(num(d[w.y]))}
                >
                  <title>{`${labels[i]}: ${num(d[w.y]).toLocaleString()}`}</title>
                </rect>
              ))}
            </g>
          </>
        )
      }}
    </ChartFrame>
  )
}
