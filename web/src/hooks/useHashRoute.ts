import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createSession } from '@/lib/api'
import { parseHash } from '@/utils/route'

const subscribe = (cb: () => void) => {
  addEventListener('hashchange', cb)
  return () => removeEventListener('hashchange', cb)
}

// Route from the URL hash (#<id> or #/audit/<id>); with no id, creates a session and puts it in the hash.
export function useHashRoute() {
  const { view, id } = parseHash(useSyncExternalStore(subscribe, () => location.hash))
  const [error, setError] = useState<string | null>(null)
  const creating = useRef(false)

  useEffect(() => {
    if (id || creating.current) return
    creating.current = true
    createSession()
      .then((s) => (location.hash = s.id))
      .catch((e: Error) => setError(e.message))
  }, [id])

  return { view, id, error }
}
