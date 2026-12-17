import type { ServerEvent, Session } from './types'

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json()
}

export const createSession = () =>
  fetch('/api/sessions', { method: 'POST' }).then((r) => json<{ id: string }>(r))

export const getSession = (id: string) => fetch(`/api/sessions/${id}`).then((r) => json<Session>(r))

export const postMessage = (id: string, content: string) =>
  fetch(`/api/sessions/${id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  }).then((r) => json<{ status: string }>(r))

const EVENT_TYPES = ['token', 'tool_call', 'tool_result', 'dashboard', 'error', 'done'] as const

// The server closes the stream after `done`; close first or EventSource reconnects.
export function openStream(id: string, onEvent: (e: ServerEvent) => void, onEnd: () => void) {
  const es = new EventSource(`/api/sessions/${id}/stream`)
  const end = () => {
    es.close()
    onEnd()
  }
  for (const type of EVENT_TYPES) {
    es.addEventListener(type, (ev) => {
      onEvent(JSON.parse((ev as MessageEvent<string>).data))
      if (type === 'done') end()
    })
  }
  es.onerror = end
  return () => es.close()
}
