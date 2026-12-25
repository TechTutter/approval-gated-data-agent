import { useEffect, useRef, useState } from 'react'
import { chunkRate } from '@/lib/reducer'

// Ticks every second for the elapsed timer; tokens/s refreshed every 5s, not on every chunk.
// rate is null until the first 5s window completes.
export function useTurnClock(chunkTimes: number[]) {
  const [now, setNow] = useState(() => Date.now())
  const [rate, setRate] = useState<number | null>(null)
  const times = useRef(chunkTimes)
  useEffect(() => {
    times.current = chunkTimes
  })
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    const r = setInterval(() => setRate(chunkRate(times.current, Date.now())), 5000)
    return () => {
      clearInterval(t)
      clearInterval(r)
    }
  }, [])
  return { now, rate }
}
