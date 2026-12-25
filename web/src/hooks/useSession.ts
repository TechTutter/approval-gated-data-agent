import { useCallback, useEffect, useReducer, useRef } from 'react'
import { getSession, openStream, postMessage } from '@/lib/api'
import { initialState, reducer, statusLabel, toMsgs } from '@/lib/reducer'
import type { Approval } from '@/lib/types'

// One chat session: loads history, (re)opens the SSE stream, sends messages, resumes after a decision.
export function useSession(id: string) {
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

  const onDecided = (approval: Approval, outcome: string) => {
    dispatch({ type: 'decided', tool: approval.tool, outcome })
    resume()
  }

  // Dashboards and approval cards that go after the first n chat messages.
  const attachmentsAt = (n: number) => ({
    dashboards: state.dashboards.filter((d) => d.at === n).map((d) => d.spec),
    approvals: state.approvals.filter((a) => a.at === n).map((a) => a.approval),
  })

  return { state, status: statusLabel(state), send, onDecided, attachmentsAt }
}
