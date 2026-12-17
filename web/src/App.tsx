import { useEffect, useReducer, useRef } from 'react'
import { createSession, getSession, openStream, postMessage } from './api'
import { Dashboard } from './dashboard/Dashboard'
import { Chat } from './Chat'
import { initialState, reducer, toMsgs } from './reducer'
import { Timeline } from './Timeline'

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const sessionId = useRef('')
  const closeStream = useRef<() => void>(() => {})
  const started = useRef(false)

  const stream = () => {
    closeStream.current()
    closeStream.current = openStream(sessionId.current, dispatch, () => dispatch({ type: 'done' }))
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    ;(async () => {
      let id = location.hash.slice(1)
      if (!id) {
        id = (await createSession()).id
        location.hash = id
      }
      sessionId.current = id
      const s = await getSession(id)
      dispatch({ type: 'history', messages: toMsgs(s.messages) })
      if (s.status !== 'idle') {
        dispatch({ type: 'resume' })
        stream()
      }
    })().catch((e: Error) => dispatch({ type: 'error', message: e.message }))
  }, [])

  const send = async (text: string) => {
    dispatch({ type: 'send', text })
    try {
      await postMessage(sessionId.current, text)
      stream()
    } catch (e) {
      dispatch({ type: 'error', message: (e as Error).message })
      dispatch({ type: 'done' })
    }
  }

  return (
    <main className="layout">
      <Chat messages={state.messages} running={state.running} error={state.error} onSend={send}>
        {state.dashboards.map((spec, i) => (
          <Dashboard key={i} spec={spec} />
        ))}
      </Chat>
      <aside>
        <h2>Run timeline</h2>
        <Timeline rows={state.timeline} />
      </aside>
    </main>
  )
}
