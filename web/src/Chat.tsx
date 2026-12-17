import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { duration } from './format'
import { chunkRate, type Msg } from './reducer'

type Props = {
  messages: Msg[]
  running: boolean
  status: string | null
  turnStart: number | null
  chunkTimes: number[]
  error: string | null
  onSend: (t: string) => void
  // What goes after the first n messages (dashboards, approval cards)
  slot?: (n: number) => ReactNode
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
    <div className="max-w-[85%] self-start text-xs text-muted-foreground">
      <button
        className="inline-flex items-center gap-1 hover:text-foreground"
        aria-expanded={show}
        onClick={() => setOpen(!show)}
      >
        {show ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        {live ? 'Thinking…' : `Thought for ${secs(m.thoughtMs ?? 0)}s`}
      </button>
      {show && (
        <pre
          ref={box}
          className="mt-1 max-h-36 overflow-auto font-sans text-xs whitespace-pre-wrap italic"
        >
          {m.text}
        </pre>
      )}
    </div>
  )
}

function Status({
  label,
  since,
  chunkTimes,
}: {
  label: string
  since: number | null
  chunkTimes: number[]
}) {
  const [now, setNow] = useState(() => Date.now())
  const [rate, setRate] = useState<number | null>(null)
  const times = useRef(chunkTimes)
  useEffect(() => {
    times.current = chunkTimes
  })
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    // refreshed every 5s, not on every chunk; "—" until the first window completes
    const r = setInterval(() => setRate(chunkRate(times.current, Date.now())), 5000)
    return () => {
      clearInterval(t)
      clearInterval(r)
    }
  }, [])
  return (
    <div className="flex items-center gap-2 text-sm" role="status">
      <span className="pulse-dot size-2 animate-[pulse-dot_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
      {label}
      {since !== null && label !== 'Waiting for your approval' && (
        <span className="text-muted-foreground"> {secs(now - since)}s</span>
      )}
      {since !== null && (
        <span className="text-xs text-muted-foreground" title="Chunks per second, last 5s">
          {rate === null ? '—' : `~${Math.round(rate)}`} tok/s
        </span>
      )}
    </div>
  )
}

export function Chat({
  messages,
  running,
  status,
  turnStart,
  chunkTimes,
  error,
  onSend,
  slot = () => null,
}: Props) {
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
    <section className="flex min-h-0 flex-col gap-2">
      <div
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto"
        ref={bubbles}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        {!messages.length && !running && (
          <div className="my-auto flex flex-col items-start gap-2 rounded-lg border border-dashed p-4">
            <p className="text-sm text-muted-foreground">Ask about the data, or try:</p>
            {EXAMPLES.map((q) => (
              <Button
                key={q}
                variant="outline"
                size="sm"
                className="h-auto whitespace-normal py-1.5 text-left font-normal"
                onClick={() => onSend(q)}
              >
                {q}
              </Button>
            ))}
          </div>
        )}
        {slot(0)}
        {messages.map((m, i) => (
          <Fragment key={i}>
            {m.role === 'thinking' ? (
              <Thought m={m} />
            ) : (
              <div
                className={cn(
                  'max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap',
                  m.role === 'user'
                    ? 'self-end bg-primary/15 text-foreground'
                    : 'self-start bg-muted text-foreground',
                )}
              >
                {m.text}
                {m.usage && (
                  <div className="mt-1 text-xs text-muted-foreground">
                    in {m.usage.input_tokens.toLocaleString()} · out{' '}
                    {m.usage.output_tokens.toLocaleString()} tokens · {duration(m.usage.ms)}
                  </div>
                )}
              </div>
            )}
            {slot(i + 1)}
          </Fragment>
        ))}
        {error && (
          <div className="self-start rounded-lg border border-destructive px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}
      </div>
      {status && (
        <Status label={status} since={running ? turnStart : null} chunkTimes={chunkTimes} />
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Textarea
          className="max-h-32 min-h-9 flex-1 resize-none py-2"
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
        <Button disabled={running || !text.trim()}>Send</Button>
      </form>
    </section>
  )
}
