import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const TONE: Record<string, string> = {
  ok: 'text-success',
  approved: 'text-success',
  running: 'text-warning',
  pending: 'text-warning',
  error: 'text-destructive',
  rejected: 'text-destructive',
  expired: 'text-muted-foreground',
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn('font-normal', TONE[status], className)}>
      {status}
    </Badge>
  )
}
