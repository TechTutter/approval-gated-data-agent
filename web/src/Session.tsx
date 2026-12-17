import { useCallback, useEffect, useReducer, useRef } from 'react'
import { getSession, openStream, postMessage } from './api'
import { Dashboard } from './dashboard/Dashboard'
import { ApprovalCard } from './ApprovalCard'
import { Chat } from './Chat'
import { initialState, reducer, statusLabel, toMsgs } from './reducer'
import { compact } from './format'
import { Timeline } from './Timeline'

export function Session({ id, hidden }: { id: string; hidden: boolean }) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const closeStream = useRef<() => void>(() => {})

  const resume = useCallback(() => {
    dispatch({ type: 'resume' })
    closeStream.current()
    closeStream.current = openStream(id, dispatch, () => dispatch({ type: 'done' }))
  }, [id])

  useEffect(() => {
    let cancelled = false
    getSession(id)
      .then((s) => {
        if (cancelled) return
        dispatch({ type: 'history', messages: toMsgs(s.messages) })
        if (s.pending_approval)
          dispatch({ type: 'approval_required', approval: s.pending_approval })
        else if (s.status !== 'idle') resume()
      })
      .catch((e: Error) => dispatch({ type: 'error', message: e.message }))
    return () => {
      cancelled = true
      closeStream.current()
    }
  }, [id, resume])

  const send = async (text: string) => {
    dispatch({ type: 'send', text })
    try {
      await postMessage(id, text)
      resume()
    } catch (e) {
      dispatch({ type: 'error', message: (e as Error).message })
      dispatch({ type: 'done' })
    }
  }

  return (
    <main
      className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:overflow-hidden"
      hidden={hidden}
    >
      <Chat
        messages={state.messages}
        running={state.running}
        status={statusLabel(state)}
        turnStart={state.turnStart}
        chunkTimes={state.chunkTimes}
        error={state.error}
        onSend={send}
      >
        {state.dashboards.map((spec, i) => (
          <Dashboard key={i} spec={spec} />
        ))}
        {state.approvals.map((a) => (
          <ApprovalCard key={a.id} approval={a} onDecided={resume} />
        ))}
      </Chat>
      <aside className="min-h-0 overflow-auto lg:border-l lg:pl-4">
        <h2 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Run timeline
        </h2>
        {(state.totals.input_tokens > 0 || state.totals.output_tokens > 0) && (
          <p className="mb-2 text-xs text-muted-foreground">
            Session: {compact(state.totals.input_tokens)} in · {compact(state.totals.output_tokens)}{' '}
            out
          </p>
        )}
        <Timeline rows={state.timeline} />
      </aside>
    </main>
  )
}
