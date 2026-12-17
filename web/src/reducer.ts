import type { Approval, DashboardSpec, RawMessage, ServerEvent } from './types'

export type Msg = { role: 'user' | 'assistant'; text: string }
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

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'history':
      return { ...s, messages: a.messages, tailOpen: false }
    case 'send':
      return {
        ...s,
        messages: [...s.messages, { role: 'user', text: a.text }],
        tailOpen: false,
        running: true,
        error: null,
      }
    case 'resume':
      return { ...s, running: true, error: null }
    case 'token': {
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
        ...s,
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
      return { ...s, approvals: [...s.approvals, a.approval], tailOpen: false, running: false }
    case 'error':
      return { ...s, error: a.message }
    case 'done':
      return { ...s, tailOpen: false, running: false }
  }
}
