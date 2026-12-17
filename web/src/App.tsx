import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createSession } from './api'
import { AuditPage } from './AuditPage'
import { parseHash } from './route'
import { Session } from './Session'

const subscribe = (cb: () => void) => {
  addEventListener('hashchange', cb)
  return () => removeEventListener('hashchange', cb)
}

export default function App() {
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

  if (!id) return <p className="muted">{error ?? 'Starting session...'}</p>
  return (
    <>
      <nav>
        <a href={`#${id}`} className={view === 'chat' ? 'active' : ''}>
          Chat
        </a>
        <a href={`#/audit/${id}`} className={view === 'audit' ? 'active' : ''}>
          Audit
        </a>
      </nav>
      <Session key={id} id={id} hidden={view === 'audit'} />
      {view === 'audit' && <AuditPage id={id} />}
    </>
  )
}
