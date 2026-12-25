import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useApproval, type Outcome } from '@/hooks/useApproval'
import type { Approval } from '@/lib/types'

type Props = { approval: Approval; onDecided: (outcome: Outcome) => void }

export function ApprovalCard({ approval, onDecided }: Props) {
  const [reason, setReason] = useState('')
  const { outcome, error, submit } = useApproval(approval, onDecided)
  const { preview } = approval
  const done = outcome !== null
  const card = useRef<HTMLDivElement>(null)
  // A new card can land below the fold (charts above it grow after layout): bring it into view.
  useEffect(() => {
    if (approval.status === 'pending') card.current?.scrollIntoView?.({ block: 'nearest' })
  }, [approval.status])

  return (
    <Card ref={card} className="gap-3 border-warning/60 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Approval required: {approval.tool}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-4">
        <div className="rounded-md bg-muted px-3 py-2 text-sm">
          {preview.product} ({preview.field}):{' '}
          <span className="text-destructive line-through">{String(preview.old)}</span>
          {' → '}
          <span className="font-semibold text-success">{String(preview.new)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
            aria-label="reason"
            disabled={done}
            className="h-8 min-w-40 flex-1"
          />
          <Button size="sm" disabled={done} onClick={() => submit('approve', reason)}>
            Approve
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={done}
            onClick={() => submit('reject', reason)}
          >
            Reject
          </Button>
          {outcome && <span className="text-sm text-muted-foreground">{outcome}</span>}
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}
