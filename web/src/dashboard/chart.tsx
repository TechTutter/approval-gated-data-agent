import type { ReactNode } from 'react'
import type { ScaleLinear } from 'd3'
import { HEIGHT, MARGIN, useWidth } from './chartUtils'

export function ChartFrame({ children }: { children: (width: number) => ReactNode }) {
  const [ref, width] = useWidth()
  return (
    <div ref={ref} className="w-full">
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img">
          {children(width)}
        </svg>
      )}
    </div>
  )
}

type AxesProps = {
  labels: string[]
  xPos: (label: string) => number
  y: ScaleLinear<number, number>
  innerWidth: number
}

export function Axes({ labels, xPos, y, innerWidth }: AxesProps) {
  const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom
  const step = Math.ceil(labels.length / Math.max(1, Math.floor(innerWidth / 60)))
  const fmt = y.tickFormat(5, '~s')
  return (
    <g
      fontSize={11}
      fill="var(--muted-foreground)"
      transform={`translate(${MARGIN.left},${MARGIN.top})`}
    >
      {y.ticks(5).map((t) => (
        <g key={t} transform={`translate(0,${y(t)})`}>
          <line x2={innerWidth} stroke="var(--border)" />
          <text x={-6} dy="0.32em" textAnchor="end">
            {fmt(t)}
          </text>
        </g>
      ))}
      {labels.map(
        (l, i) =>
          i % step === 0 && (
            <text key={l} x={xPos(l)} y={innerHeight + 18} textAnchor="middle">
              {l}
            </text>
          ),
      )}
    </g>
  )
}
