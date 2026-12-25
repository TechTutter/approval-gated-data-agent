import { AuditTable } from '@/components/AuditTable'
import { useAudit } from '@/hooks/useAudit'

export function AuditPage({ id }: { id: string }) {
  const { rows, error } = useAudit(id)

  return (
    <section className="min-h-0 flex-1 overflow-auto p-4">
      <h2 className="mb-3 text-base font-semibold">Audit log</h2>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {rows && <AuditTable rows={rows} />}
      {!rows && !error && <p className="text-sm text-muted-foreground">Loading...</p>}
    </section>
  )
}
