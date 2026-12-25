import { ChevronRight } from 'lucide-react'
import { StatusBadge } from '@/components/StatusBadge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { pretty } from '@/utils/format'
import type { ToolRow } from '@/lib/reducer'

function status(r: ToolRow) {
  if (r.result === undefined) return 'running'
  return r.isError ? 'error' : 'ok'
}

const Pre = ({ children }: { children: string }) => (
  <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 font-mono text-xs">{children}</pre>
)

const Label = ({ children }: { children: string }) => (
  <h4 className="mt-2 mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
    {children}
  </h4>
)

export function Timeline({ rows }: { rows: ToolRow[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No tool calls yet.</p>
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {rows.map((r) => (
        <li key={r.id} className="rounded-md border bg-card text-card-foreground">
          <Collapsible className="group">
            <CollapsibleTrigger className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm">
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{r.tool}</span>
              {r.durationMs !== undefined && (
                <span className="text-xs text-muted-foreground">{r.durationMs} ms</span>
              )}
              <StatusBadge status={status(r)} />
            </CollapsibleTrigger>
            <CollapsibleContent className="px-2.5 pb-2">
              <Label>args</Label>
              <Pre>{pretty(r.args)}</Pre>
              {r.result !== undefined && (
                <>
                  <Label>result</Label>
                  <Pre>{pretty(r.result)}</Pre>
                </>
              )}
            </CollapsibleContent>
          </Collapsible>
        </li>
      ))}
    </ul>
  )
}
