import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { AuditTable } from './AuditTable'
import type { AuditRow } from '@/lib/types'

const row: AuditRow = {
  id: 1,
  session_id: 's1',
  ts: '2026-01-01T10:00:00Z',
  actor: 'user:demo',
  tool: 'propose_price_update',
  args: { product_id: 1 },
  result_summary: 'rejected by user',
  status: 'rejected',
  duration_ms: 7,
  approval_id: 'a1',
}

it('renders one row per audit entry with approval id and status', () => {
  render(
    <AuditTable rows={[row, { ...row, id: 2, actor: 'agent', approval_id: null, status: 'ok' }]} />,
  )
  expect(screen.getAllByRole('row')).toHaveLength(3)
  expect(screen.getByText('a1')).toBeInTheDocument()
  expect(screen.getByText('rejected')).toBeInTheDocument()
  expect(screen.getByText('user:demo')).toBeInTheDocument()
})
