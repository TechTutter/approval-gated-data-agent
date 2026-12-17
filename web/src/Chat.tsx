import { useState, type ReactNode } from 'react'
import type { Msg } from './reducer'

type Props = {
  messages: Msg[]
  running: boolean
  error: string | null
  onSend: (t: string) => void
  children?: ReactNode
}

export function Chat({ messages, running, error, onSend, children }: Props) {
  const [text, setText] = useState('')
  return (
    <section className="chat">
      <div className="bubbles">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.text}
          </div>
        ))}
        {children}
        {error && <div className="bubble error">{error}</div>}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim() || running) return
          onSend(text.trim())
          setText('')
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask about the data"
          aria-label="message"
        />
        <button disabled={running || !text.trim()}>Send</button>
      </form>
    </section>
  )
}
