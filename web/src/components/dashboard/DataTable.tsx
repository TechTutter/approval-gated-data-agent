import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { TableWidget } from '@/lib/types'

export function DataTable({ w }: { w: TableWidget }) {
  return (
    <Table containerClassName="max-h-80" className="text-xs">
      <TableHeader>
        <TableRow>
          {w.columns.map((c) => (
            <TableHead key={c} className="h-8">
              {c}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {w.rows.map((row, i) => (
          <TableRow key={i}>
            {row.map((cell, j) => (
              <TableCell key={j} className="py-1.5">
                {String(cell ?? '')}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
