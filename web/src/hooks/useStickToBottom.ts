import { useEffect, useRef, type UIEvent } from 'react'

// Follow new content unless the user scrolled up; stick() re-pins after the user sends.
export function useStickToBottom<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const pinned = useRef(true)
  useEffect(() => {
    const el = ref.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  })
  const onScroll = (e: UIEvent<T>) => {
    const el = e.currentTarget
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }
  const stick = () => {
    pinned.current = true
  }
  return { ref, onScroll, stick }
}
