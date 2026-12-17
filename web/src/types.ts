export type SessionStatus = 'idle' | 'queued' | 'running' | 'awaiting_approval'

export type Block = { type: string; text?: string }
export type RawMessage = { role: 'user' | 'assistant'; content: string | Block[] }

export type Session = {
  id: string
  status: SessionStatus
  messages: RawMessage[]
  created_at: string
  updated_at: string
}

export type ServerEvent =
  | { type: 'token'; text: string }
  | { type: 'tool_call'; id: string; tool: string; args: unknown }
  | { type: 'tool_result'; id: string; result: string; is_error: boolean; duration_ms: number }
  | { type: 'error'; message: string }
  | { type: 'done' }
