import type { AuditRow, ServerEvent, Session } from '@/lib/types'

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json()
}

export const createSession = () =>
  fetch('/api/sessions', { method: 'POST' }).then((r) => json<{ id: string }>(r))

export const getSession = (id: string) => fetch(`/api/sessions/${id}`).then((r) => json<Session>(r))

export const getAudit = (id: string) =>
  fetch(`/api/sessions/${id}/audit`).then((r) => json<AuditRow[]>(r))

export const postMessage = (id: string, content: string) =>
  fetch(`/api/sessions/${id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  }).then((r) => json<{ status: string }>(r))

// 409 means already decided or expired.
export async function decide(id: string, decision: 'approve' | 'reject', reason: string) {
  const res = await fetch(`/api/approvals/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, ...(reason && { reason }) }),
  })
  if (res.status === 409) return 'conflict'
  await json(res)
  return 'ok'
}

const EVENT_TYPES = [
  'thinking',
  'token',
  'tool_call',
  'tool_result',
  'dashboard',
  'approval_required',
  'error',
  'done',
] as const

// The server closes the stream after `done`; close first or EventSource reconnects.
export function openStream(id: string, onEvent: (e: ServerEvent) => void, onEnd: () => void) {
  const es = new EventSource(`/api/sessions/${id}/stream`)
  const end = () => {
    es.close()
    onEnd()
  }
  for (const type of EVENT_TYPES) {
    es.addEventListener(type, (ev) => {
      // A connection failure also fires 'error', without data; onerror handles that one.
      if (!(ev instanceof MessageEvent)) return
      onEvent(JSON.parse(ev.data))
      if (type === 'done' || type === 'approval_required') end()
    })
  }
  es.onerror = end
  return () => es.close()
}
