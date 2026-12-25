import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApprovalCard } from './ApprovalCard'
import { decide } from '@/lib/api'
import type { Approval } from '@/lib/types'

vi.mock('@/lib/api', () => ({ decide: vi.fn() }))

const approval: Approval = {
  id: 'a1',
  session_id: 's1',
  tool: 'propose_price_update',
  args: {},
  preview: { product_id: 1, product: 'Classic Lamp', field: 'price', old: 19.9, new: 24.9 },
  status: 'pending',
  decided_by: null,
  decided_at: null,
  reason: null,
}

beforeEach(() => vi.mocked(decide).mockReset())

describe('ApprovalCard', () => {
  it('shows the old to new diff', () => {
    render(<ApprovalCard approval={approval} onDecided={() => {}} />)
    expect(screen.getByText('19.9')).toBeInTheDocument()
    expect(screen.getByText('24.9')).toBeInTheDocument()
  })

  it('disables buttons after approve, sends the reason and resumes', async () => {
    vi.mocked(decide).mockResolvedValue('ok')
    const onDecided = vi.fn()
    render(<ApprovalCard approval={approval} onDecided={onDecided} />)
    fireEvent.change(screen.getByLabelText('reason'), { target: { value: 'ok by me' } })
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled()
    expect(decide).toHaveBeenCalledWith('a1', 'approve', 'ok by me')
    expect(onDecided).toHaveBeenCalledWith('approved')
  })

  it('shows "already decided" on 409 and does not resume', async () => {
    vi.mocked(decide).mockResolvedValue('conflict')
    const onDecided = vi.fn()
    render(<ApprovalCard approval={approval} onDecided={onDecided} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(await screen.findByText('already decided')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled()
    expect(onDecided).not.toHaveBeenCalled()
  })
})
