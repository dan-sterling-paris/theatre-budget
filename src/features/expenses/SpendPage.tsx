import { useState } from 'react'
import { expenseBasis } from '../../calc/vat'
import { Button, Card, Empty, Header, Page, Sheet } from '../../components/ui'
import { useDeleteExpense } from '../../lib/api'
import { shortDate } from '../../lib/dates'
import { formatGBP } from '../../lib/money'
import type { Expense } from '../../lib/types'
import { useShowCtx } from '../shows/context'

export function SpendPage() {
  const { show, expenses, lines, totals, quickAdd } = useShowCtx()
  const del = useDeleteExpense(show.id)
  const [selected, setSelected] = useState<Expense | null>(null)
  const lineName = (id: string | null) => {
    const l = id ? lines.find((x) => x.id === id) : null
    return l ? `${l.department} › ${l.name}` : 'Unallocated'
  }
  const committed = expenses.filter((e) => e.status === 'committed').reduce((a, e) => a + expenseBasis(e, show.vat_registered), 0)

  return (
    <>
      <Header title="Spend" sub={`${formatGBP(totals.actual, true)} logged${committed ? ` · ${formatGBP(committed, true)} committed` : ''}`} back=".." />
      <Page>
        {expenses.length === 0 ? (
          <Empty title="No spend logged yet" action={<Button onClick={() => quickAdd()}>Log spend</Button>}>
            Tap + at any time to log a receipt against a budget line.
          </Empty>
        ) : (
          <Card className="divide-y divide-zinc-100 p-0">
            {expenses.map((e) => (
              <button key={e.id} onClick={() => setSelected(e)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-zinc-50">
                <div className="w-12 shrink-0 text-xs text-zinc-400">{shortDate(e.spent_on)}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{e.supplier || lineName(e.budget_line_id)}</div>
                  <div className="truncate text-xs text-zinc-400">
                    {e.supplier ? lineName(e.budget_line_id) : ''}{e.status === 'committed' ? ' · committed' : ''}
                  </div>
                </div>
                <div className="num text-sm font-medium">{formatGBP(expenseBasis(e, show.vat_registered))}</div>
              </button>
            ))}
          </Card>
        )}
      </Page>
      <Sheet open={!!selected} onClose={() => setSelected(null)} title="Expense">
        {selected && (
          <div className="space-y-3 text-sm">
            <div className="num text-3xl font-semibold">{formatGBP(selected.gross_pence)}</div>
            <div className="text-zinc-500">{formatGBP(selected.net_pence)} net + {formatGBP(selected.vat_pence)} VAT</div>
            <div>{lineName(selected.budget_line_id)}</div>
            <div className="text-zinc-500">{selected.supplier ?? 'No supplier'} · {shortDate(selected.spent_on)} · {selected.status}</div>
            <Button
              variant="danger"
              className="w-full"
              onClick={() => {
                if (confirm('Delete this expense?')) {
                  del.mutate(selected.id)
                  setSelected(null)
                }
              }}
            >
              Delete expense
            </Button>
          </div>
        )}
      </Sheet>
    </>
  )
}
