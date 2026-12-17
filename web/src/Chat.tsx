import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Msg } from './reducer'

type Props = {
  messages: Msg[]
  running: boolean
  status: string | null
  turnStart: number | null
  error: string | null
  onSend: (t: string) => void
  children?: ReactNode
}

const EXAMPLES = [
  'Build a dashboard with revenue by month in 2025 and the top 5 categories by revenue',
  'Which products have fewer than 10 units in stock?',
  'Propose raising the price of product 3 by 10%',
]

const secs = (ms: number) => Math.max(0, Math.round(ms / 1000))

function Thought({ m }: { m: Msg }) {
  const live = m.thoughtMs === undefined
  const [open, setOpen] = useState<boolean | null>(null) // null: follow `live`
  const box = useRef<HTMLPreElement>(null)
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [m.text, open])
  const show = open ?? live
  return (
    <div className="thought">
      <button className="link" aria-expanded={show} onClick={() => setOpen(!show)}>
        {show ? '▾' : '▸'} {live ? 'Thinking…' : `Thought for ${secs(m.thoughtMs ?? 0)}s`}
      </button>
      {show && (
        <pre ref={box} className="thought-text">
          {m.text}
        </pre>
      )}
    </div>
  )
}

function Status({ label, since }: { label: string; since: number | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="status" role="status">
      <span className="pulse" />
      {label}
      {since !== null && label !== 'Waiting for your approval' && (
        <span className="muted"> {secs(now - since)}s</span>
      )}
    </div>
  )
}

export function Chat({ messages, running, status, turnStart, error, onSend, children }: Props) {
  const [text, setText] = useState('')
  const bubbles = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  // Follow new content unless the user scrolled up.
  useEffect(() => {
    const el = bubbles.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  })
  const submit = () => {
    if (!text.trim() || running) return
    onSend(text.trim())
    setText('')
    stick.current = true
  }
  return (
    <section className="chat">
      <div
        className="bubbles"
        ref={bubbles}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        {!messages.length && !running && (
          <div className="empty">
            <p className="muted">Ask about the data, or try:</p>
            {EXAMPLES.map((q) => (
              <button key={q} className="example" onClick={() => onSend(q)}>
                {q}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) =>
          m.role === 'thinking' ? (
            <Thought key={i} m={m} />
          ) : (
            <div key={i} className={`bubble ${m.role}`}>
              {m.text}
            </div>
          ),
        )}
        {children}
        {error && <div className="bubble error">{error}</div>}
      </div>
      {status && <Status label={status} since={running ? turnStart : null} />}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <textarea
          value={text}
          rows={1}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder="Ask about the data (Enter to send, Shift+Enter for newline)"
          aria-label="message"
        />
        <button disabled={running || !text.trim()}>Send</button>
      </form>
    </section>
  )
}
