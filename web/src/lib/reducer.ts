import type { Approval, DashboardSpec, RawMessage, ServerEvent, Usage } from './types'

// 'thinking' is a model round's reasoning; it is live until the answer or a tool call starts.
export type Msg = {
  role: 'user' | 'assistant' | 'thinking'
  text: string
  startedAt?: number
  thoughtMs?: number
  usage?: Usage & { ms: number }
}
export type ToolRow = {
  id: string
  tool: string
  args: unknown
  result?: string
  isError?: boolean
  durationMs?: number
}

export type State = {
  messages: Msg[]
  // true while the last message is an assistant bubble still receiving tokens
  tailOpen: boolean
  timeline: ToolRow[]
  // `at`: how many messages came before it, so the chat shows it in conversation order
  dashboards: { spec: DashboardSpec; at: number }[]
  approvals: { approval: Approval; at: number }[]
  running: boolean
  turnStart: number | null
  lastEvent: ServerEvent | null
  error: string | null
  // arrival times of recent thinking/token chunks, for tokens/s
  chunkTimes: number[]
  totals: Usage
}

export type Action =
  | ServerEvent
  | { type: 'history'; messages: Msg[] }
  | { type: 'send'; text: string }
  | { type: 'resume' }
  | { type: 'decided'; tool: string; outcome: string }

export const initialState: State = {
  messages: [],
  tailOpen: false,
  timeline: [],
  dashboards: [],
  approvals: [],
  running: false,
  turnStart: null,
  lastEvent: null,
  error: null,
  chunkTimes: [],
  totals: { input_tokens: 0, output_tokens: 0 },
}

// Chunks per second over the last windowMs.
export function chunkRate(times: number[], now: number, windowMs = 5000): number {
  return times.filter((t) => t > now - windowMs && t <= now).length / (windowMs / 1000)
}

const track = (s: State): State => {
  const now = Date.now()
  return { ...s, chunkTimes: [...s.chunkTimes.filter((t) => t > now - 10000), now] }
}

// Content is a string or a list of blocks; only text blocks are shown.
export function toMsgs(raw: RawMessage[]): Msg[] {
  return raw.flatMap((m) => {
    const text =
      typeof m.content === 'string'
        ? m.content
        : m.content
            .filter((b) => b.type === 'text')
            .map((b) => b.text ?? '')
            .join('')
    return text ? [{ role: m.role, text }] : []
  })
}

// Freeze the live thinking block (if it is the tail) so it shows "Thought for Ns".
function endThought(s: State): State {
  const last = s.messages[s.messages.length - 1]
  if (last?.role !== 'thinking' || last.thoughtMs !== undefined) return s
  const done = { ...last, thoughtMs: Date.now() - (last.startedAt ?? Date.now()) }
  return { ...s, messages: [...s.messages.slice(0, -1), done] }
}

// What the agent is doing right now, from the last event; null when idle.
export function statusLabel(s: State): string | null {
  const e = s.lastEvent
  if (e?.type === 'approval_required') return 'Waiting for your approval'
  if (!s.running) return null
  if (e?.type === 'token') return 'Writing answer…'
  if (e?.type === 'tool_call') return `Running ${e.tool}…`
  return 'Thinking…'
}

export function reducer(s: State, a: Action): State {
  if (a.type !== 'history' && a.type !== 'send' && a.type !== 'resume' && a.type !== 'decided')
    s = { ...s, lastEvent: a }
  switch (a.type) {
    case 'history':
      return { ...s, messages: a.messages, tailOpen: false }
    case 'send':
      return {
        ...s,
        messages: [...s.messages, { role: 'user', text: a.text }],
        tailOpen: false,
        running: true,
        turnStart: Date.now(),
        lastEvent: null,
        error: null,
        chunkTimes: [],
      }
    case 'resume':
      return {
        ...s,
        running: true,
        turnStart: Date.now(),
        lastEvent: null,
        error: null,
        chunkTimes: [],
      }
    case 'thinking': {
      s = track(s)
      const last = s.messages[s.messages.length - 1]
      if (last?.role === 'thinking' && last.thoughtMs === undefined) {
        const messages = [...s.messages.slice(0, -1), { ...last, text: last.text + a.text }]
        return { ...s, messages }
      }
      const t: Msg = { role: 'thinking', text: a.text, startedAt: Date.now() }
      return { ...s, messages: [...s.messages, t], tailOpen: false }
    }
    case 'token': {
      s = endThought(track(s))
      if (s.tailOpen) {
        const last = s.messages[s.messages.length - 1]
        const messages = [...s.messages.slice(0, -1), { ...last, text: last.text + a.text }]
        return { ...s, messages }
      }
      return {
        ...s,
        messages: [...s.messages, { role: 'assistant', text: a.text }],
        tailOpen: true,
      }
    }
    case 'tool_call':
      return {
        ...endThought(s),
        tailOpen: false,
        timeline: [...s.timeline, { id: a.id, tool: a.tool, args: a.args }],
      }
    case 'tool_result':
      return {
        ...s,
        timeline: s.timeline.map((r) =>
          r.id === a.id
            ? { ...r, result: a.result, isError: a.is_error, durationMs: a.duration_ms }
            : r,
        ),
      }
    case 'dashboard':
      return { ...s, dashboards: [...s.dashboards, { spec: a.spec, at: s.messages.length }] }
    case 'approval_required':
      return {
        ...endThought(s),
        approvals: [...s.approvals, { approval: a.approval, at: s.messages.length }],
        tailOpen: false,
        running: false,
      }
    case 'decided': {
      // A proposal gets no tool_result event: its result is the human decision.
      const i = s.timeline.findLastIndex((r) => r.tool === a.tool && r.result === undefined)
      if (i < 0) return s
      const timeline = s.timeline.map((r, j) => (j === i ? { ...r, result: a.outcome } : r))
      return { ...s, timeline }
    }
    case 'error':
      return { ...endThought(s), error: a.message }
    case 'done': {
      s = { ...endThought(s), tailOpen: false, running: false }
      const u = a.usage
      if (!u) return s
      const totals = {
        input_tokens: s.totals.input_tokens + u.input_tokens,
        output_tokens: s.totals.output_tokens + u.output_tokens,
      }
      const last = s.messages[s.messages.length - 1]
      if (last?.role !== 'assistant') return { ...s, totals }
      const ms = s.turnStart ? Date.now() - s.turnStart : 0
      const messages = [...s.messages.slice(0, -1), { ...last, usage: { ...u, ms } }]
      return { ...s, totals, messages }
    }
  }
}
