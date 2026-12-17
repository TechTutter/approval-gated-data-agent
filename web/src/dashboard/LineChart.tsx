import { extent, line, scaleLinear, scalePoint } from 'd3'
import type { ChartWidget } from '../types'
import { Axes, ChartFrame } from './chart'
import { HEIGHT, MARGIN, num } from './chartUtils'

export function LineChart({ w }: { w: ChartWidget }) {
  return (
    <ChartFrame>
      {(width) => {
        const innerWidth = width - MARGIN.left - MARGIN.right
        const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom
        const labels = w.data.map((d) => String(d[w.x]))
        const x = scalePoint(labels, [0, innerWidth]).padding(0.5)
        const [lo = 0, hi = 0] = extent(w.data, (d) => num(d[w.y]))
        const y = scaleLinear([Math.min(0, lo), hi], [innerHeight, 0]).nice()
        const path = line<number>()
          .x((i) => x(labels[i]) ?? 0)
          .y((i) => y(num(w.data[i][w.y])))(w.data.map((_, i) => i))
        return (
          <>
            <Axes labels={labels} xPos={(l) => x(l) ?? 0} y={y} innerWidth={innerWidth} />
            <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
              <path className="path" d={path ?? ''} />
              {w.data.map((d, i) => (
                <circle key={i} className="mark" cx={x(labels[i])} cy={y(num(d[w.y]))} r={3}>
                  <title>{`${labels[i]}: ${num(d[w.y]).toLocaleString()}`}</title>
                </circle>
              ))}
            </g>
          </>
        )
      }}
    </ChartFrame>
  )
}
