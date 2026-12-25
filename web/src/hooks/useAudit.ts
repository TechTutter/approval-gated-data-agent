import { useEffect, useState } from 'react'
import { getAudit } from '@/lib/api'
import type { AuditRow } from '@/lib/types'

export function useAudit(id: string) {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getAudit(id)
      .then(setRows)
      .catch((e: Error) => setError(e.message))
  }, [id])

  return { rows, error }
}
