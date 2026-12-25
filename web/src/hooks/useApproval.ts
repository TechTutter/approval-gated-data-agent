import { useState } from 'react'
import { decide } from '@/lib/api'
import type { Approval } from '@/lib/types'

export type Outcome = 'approved' | 'rejected' | 'expired' | 'already decided'

// Sends approve/reject once; a 409 means another tab or click already decided it.
export function useApproval(approval: Approval, onDecided: (outcome: Outcome) => void) {
  const [outcome, setOutcome] = useState<Outcome | null>(
    approval.status === 'pending' ? null : approval.status,
  )
  const [error, setError] = useState<string | null>(null)

  const submit = async (decision: 'approve' | 'reject', reason: string) => {
    setError(null)
    try {
      if ((await decide(approval.id, decision, reason)) === 'conflict') {
        setOutcome('already decided')
        return
      }
      const o = decision === 'approve' ? 'approved' : 'rejected'
      setOutcome(o)
      onDecided(o)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return { outcome, error, submit }
}
