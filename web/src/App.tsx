import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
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

  if (!id)
    return <p className="p-4 text-sm text-muted-foreground">{error ?? 'Starting session...'}</p>
  const tab = (active: boolean) =>
    cn(
      buttonVariants({ variant: 'ghost', size: 'sm' }),
      active && 'bg-accent text-accent-foreground',
    )
  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-12 shrink-0 items-center gap-4 border-b px-4">
        <span className="text-sm font-semibold tracking-tight">Data agent</span>
        <nav className="flex gap-1">
          <a href={`#${id}`} className={tab(view === 'chat')}>
            Chat
          </a>
          <a href={`#/audit/${id}`} className={tab(view === 'audit')}>
            Audit
          </a>
        </nav>
      </header>
      <Session key={id} id={id} hidden={view === 'audit'} />
      {view === 'audit' && <AuditPage id={id} />}
    </div>
  )
}
