export type SessionStatus = 'idle' | 'queued' | 'running' | 'awaiting_approval'

export type Block = { type: string; text?: string }
export type RawMessage = { role: 'user' | 'assistant'; content: string | Block[] }

export type Session = {
  id: string
  status: SessionStatus
  messages: RawMessage[]
  pending_approval: Approval | null
  created_at: string
  updated_at: string
}

export type KpiWidget = {
  type: 'kpi'
  label: string
  value: number
  delta?: number
  source?: number
}
export type ChartWidget = {
  type: 'bar' | 'line'
  title: string
  x: string
  y: string
  data: Record<string, unknown>[]
  source?: number
}
export type TableWidget = {
  type: 'table'
  title?: string
  columns: string[]
  rows: unknown[][]
  source?: number
}
export type Widget = KpiWidget | ChartWidget | TableWidget
export type DashboardSpec = { title: string; widgets: Widget[]; sources: string[] }

export type Approval = {
  id: string
  session_id: string
  tool: string
  args: Record<string, unknown>
  preview: { product_id: number; product: string; field: string; old: unknown; new: unknown }
  status: 'pending' | 'approved' | 'rejected' | 'expired'
  decided_by: string | null
  decided_at: string | null
  reason: string | null
}

export type AuditRow = {
  id: number
  session_id: string
  ts: string
  actor: string
  tool: string
  args: unknown
  result_summary: string
  status: 'ok' | 'error' | 'pending' | 'approved' | 'rejected'
  duration_ms: number
  approval_id: string | null
}

export type Usage = { input_tokens: number; output_tokens: number }

export type ServerEvent =
  | { type: 'thinking'; text: string }
  | { type: 'token'; text: string }
  | { type: 'tool_call'; id: string; tool: string; args: unknown }
  | { type: 'tool_result'; id: string; result: string; is_error: boolean; duration_ms: number }
  | { type: 'dashboard'; spec: DashboardSpec }
  | { type: 'approval_required'; approval: Approval }
  | { type: 'error'; message: string }
  | { type: 'done'; usage?: Usage }
