import { useEffect, useRef, useState } from 'react'

export const HEIGHT = 220
export const MARGIN = { top: 8, right: 12, bottom: 28, left: 44 }

// Charts fill their container; d3 only computes geometry, React owns the SVG.
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

// Postgres numerics often arrive as strings.
export const num = (v: unknown) => Number(v)
