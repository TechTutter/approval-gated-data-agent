import type { Approval, DashboardSpec, RawMessage, ServerEvent } from './types'

// 'thinking' is a model round's reasoning; it is live until the answer or a tool call starts.
export type Msg = {
  role: 'user' | 'assistant' | 'thinking'
  text: string
  startedAt?: number
  thoughtMs?: number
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
  dashboards: DashboardSpec[]
  approvals: Approval[]
  running: boolean
  turnStart: number | null
  lastEvent: ServerEvent | null
  error: string | null
}

export type Action =
  | ServerEvent
  | { type: 'history'; messages: Msg[] }
  | { type: 'send'; text: string }
  | { type: 'resume' }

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
  if (a.type !== 'history' && a.type !== 'send' && a.type !== 'resume') s = { ...s, lastEvent: a }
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
      }
    case 'resume':
      return { ...s, running: true, turnStart: Date.now(), lastEvent: null, error: null }
    case 'thinking': {
      const last = s.messages[s.messages.length - 1]
      if (last?.role === 'thinking' && last.thoughtMs === undefined) {
        const messages = [...s.messages.slice(0, -1), { ...last, text: last.text + a.text }]
        return { ...s, messages }
      }
      const t: Msg = { role: 'thinking', text: a.text, startedAt: Date.now() }
      return { ...s, messages: [...s.messages, t], tailOpen: false }
    }
    case 'token': {
      s = endThought(s)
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
      return { ...s, dashboards: [...s.dashboards, a.spec] }
    case 'approval_required':
      return {
        ...endThought(s),
        approvals: [...s.approvals, a.approval],
        tailOpen: false,
        running: false,
      }
    case 'error':
      return { ...endThought(s), error: a.message }
    case 'done':
      return { ...endThought(s), tailOpen: false, running: false }
  }
}
