import { ApprovalCard } from '@/components/ApprovalCard'
import { Chat } from '@/components/chat/Chat'
import { Dashboard } from '@/components/dashboard/Dashboard'
import { Timeline } from '@/components/Timeline'
import { useSession } from '@/hooks/useSession'
import { compact } from '@/utils/format'

export function ChatPage({ id, hidden }: { id: string; hidden: boolean }) {
  const { state, status, send, onDecided, attachmentsAt } = useSession(id)
  const { totals } = state

  return (
    <main
      className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:overflow-hidden"
      hidden={hidden}
    >
      <Chat
        messages={state.messages}
        running={state.running}
        status={status}
        turnStart={state.turnStart}
        chunkTimes={state.chunkTimes}
        error={state.error}
        onSend={send}
        slot={(n) => {
          const { dashboards, approvals } = attachmentsAt(n)
          return (
            <>
              {dashboards.map((spec, i) => (
                <Dashboard key={i} spec={spec} />
              ))}
              {approvals.map((a) => (
                <ApprovalCard key={a.id} approval={a} onDecided={(o) => onDecided(a, o)} />
              ))}
            </>
          )
        }}
      />
      <aside className="min-h-0 overflow-auto lg:border-l lg:pl-4">
        <h2 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Run timeline
        </h2>
        {(totals.input_tokens > 0 || totals.output_tokens > 0) && (
          <p className="mb-2 text-xs text-muted-foreground">
            Session: {compact(totals.input_tokens)} in · {compact(totals.output_tokens)} out
          </p>
        )}
        <Timeline rows={state.timeline} />
      </aside>
    </main>
  )
}
