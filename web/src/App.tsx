import { buttonVariants } from '@/components/ui/button'
import { useHashRoute } from '@/hooks/useHashRoute'
import { AuditPage } from '@/pages/AuditPage'
import { ChatPage } from '@/pages/ChatPage'
import { cn } from '@/utils/cn'

const tab = (active: boolean) =>
  cn(buttonVariants({ variant: 'ghost', size: 'sm' }), active && 'bg-accent text-accent-foreground')

export default function App() {
  const { view, id, error } = useHashRoute()

  if (!id)
    return <p className="p-4 text-sm text-muted-foreground">{error ?? 'Starting session...'}</p>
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
      {/* ChatPage stays mounted while on Audit so the live stream is not dropped */}
      <ChatPage key={id} id={id} hidden={view === 'audit'} />
      {view === 'audit' && <AuditPage id={id} />}
    </div>
  )
}
