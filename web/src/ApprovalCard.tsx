import { useState } from 'react'
import { decide } from './api'
import type { Approval } from './types'

type Outcome = 'approved' | 'rejected' | 'expired' | 'already decided'

type Props = { approval: Approval; onDecided: () => void }

export function ApprovalCard({ approval, onDecided }: Props) {
  const [reason, setReason] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(
    approval.status === 'pending' ? null : approval.status,
  )
  const [error, setError] = useState<string | null>(null)
  const { preview } = approval
  const done = outcome !== null

  const submit = async (decision: 'approve' | 'reject') => {
    setError(null)
    try {
      if ((await decide(approval.id, decision, reason)) === 'conflict') {
        setOutcome('already decided')
        return
      }
      setOutcome(decision === 'approve' ? 'approved' : 'rejected')
      onDecided()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <section className="approval">
      <h3>Approval required: {approval.tool}</h3>
      <div className="diff">
        {preview.product} ({preview.field}): <span className="old">{String(preview.old)}</span>
        {' → '}
        <span className="new">{String(preview.new)}</span>
      </div>
      <div className="actions">
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason (optional)"
          aria-label="reason"
          disabled={done}
        />{' '}
        <button disabled={done} onClick={() => submit('approve')}>
          Approve
        </button>{' '}
        <button className="reject" disabled={done} onClick={() => submit('reject')}>
          Reject
        </button>
        {outcome && <span className="muted"> {outcome}</span>}
      </div>
      {error && <p className="badge error">{error}</p>}
    </section>
  )
}
