import { StatusBadge } from '@/components/StatusBadge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { AuditRow } from '@/lib/types'
import { pretty } from '@/utils/format'

const COLUMNS = [
  'ts',
  'actor',
  'tool',
  'status',
  'duration_ms',
  'approval_id',
  'result_summary',
  'args',
]

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No tool calls recorded.</p>
  return (
    <div className="rounded-md border">
      <Table className="text-xs">
        <TableHeader>
          <TableRow>
            {COLUMNS.map((c) => (
              <TableHead key={c}>{c}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>{r.ts}</TableCell>
              <TableCell>{r.actor}</TableCell>
              <TableCell className="font-mono">{r.tool}</TableCell>
              <TableCell>
                <StatusBadge status={r.status} />
              </TableCell>
              <TableCell>{r.duration_ms}</TableCell>
              <TableCell className="font-mono">{r.approval_id}</TableCell>
              <TableCell className="whitespace-normal">{r.result_summary}</TableCell>
              <TableCell>
                <details>
                  <summary className="cursor-pointer text-muted-foreground">args</summary>
                  <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-muted p-2 font-mono">
                    {pretty(r.args)}
                  </pre>
                </details>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
