import { useEffect, useMemo, useState } from 'react'
import { splitGross } from '../../calc/vat'
import { Button, cx, ErrorNote, Label, MoneyInput, Segmented, Sheet, TextInput } from '../../components/ui'
import { useAddExpense } from '../../lib/api'
import { today } from '../../lib/dates'
import { formatGBP } from '../../lib/money'
import type { ShowCtx } from '../shows/context'

export function QuickExpenseSheet({ ctx, open, lineId, onClose }: { ctx: ShowCtx; open: boolean; lineId?: string; onClose: () => void }) {
  const { show, lines, expenses, totals } = ctx
  const add = useAddExpense()
  const [amount, setAmount] = useState(0)
  const [line, setLine] = useState<string | null>(null)
  const [vat, setVat] = useState(20)
  const [search, setSearch] = useState('')
  const [supplier, setSupplier] = useState('')
  const [date, setDate] = useState(today())
  const [status, setStatus] = useState<'paid' | 'committed'>('paid')

  useEffect(() => {
    if (!open) return
    setAmount(0); setSearch(''); setSupplier(''); setDate(today()); setStatus('paid'); add.reset()
    setLine(lineId ?? null)
    setVat(lineId ? (lines.find((l) => l.id === lineId)?.vat_rate ?? 20) : 20)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lineId])

  const budgeted = useMemo(() => lines.filter((l) => l.decision === 'include'), [lines])
  const recentIds = useMemo(() => [...new Set(expenses.map((e) => e.budget_line_id).filter(Boolean))].slice(0, 5) as string[], [expenses])
  const remainingById = useMemo(() => new Map(totals.departments.flatMap((d) => d.lines.map((l) => [l.line.id, l.remaining] as const))), [totals])
  const q = search.trim().toLowerCase()
  const options = q
    ? budgeted.filter((l) => `${l.department} ${l.name}`.toLowerCase().includes(q))
    : [...recentIds.map((id) => budgeted.find((l) => l.id === id)).filter((l): l is NonNullable<typeof l> => !!l), ...budgeted.filter((l) => !recentIds.includes(l.id))]
  const chosen = lines.find((l) => l.id === line)
  const { net, vat: vatAmt } = splitGross(amount, vat)

  async function save() {
    await add.mutateAsync({
      show_id: show.id, budget_line_id: line, spent_on: date, supplier: supplier.trim() || null,
      net_pence: net, vat_pence: vatAmt, gross_pence: amount, status, note: null,
    })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Log spend">
      <div className="space-y-4">
        <div>
          <Label hint="what you paid, inc VAT">Amount</Label>
          <MoneyInput autoFocus value={amount} onChange={setAmount} />
          {amount > 0 && vat > 0 && <div className="num mt-1 px-1 text-xs text-zinc-500">{formatGBP(net)} + {formatGBP(vatAmt)} VAT</div>}
        </div>

        <div>
          <Label hint={chosen ? <button className="text-accent" onClick={() => setLine(null)}>change</button> : undefined}>Budget line</Label>
          {chosen ? (
            <div className="flex items-center justify-between rounded-xl bg-accent-soft px-3 py-3 text-sm">
              <span className="truncate"><span className="text-zinc-500">{chosen.department} › </span>{chosen.name}</span>
              <span className="num shrink-0 pl-2 text-xs text-zinc-500">{formatGBP(remainingById.get(chosen.id) ?? 0, true)} left</span>
            </div>
          ) : (
            <>
              <TextInput placeholder="Search lines…" value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="mt-2 max-h-52 overflow-y-auto rounded-xl bg-white ring-1 ring-zinc-200">
                {options.length === 0 && <div className="p-3 text-sm text-zinc-400">{budgeted.length ? 'No matching lines.' : 'No budgeted lines yet. The spend will be logged as unallocated.'}</div>}
                {options.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => { setLine(l.id); setVat(l.vat_rate) }}
                    className={cx('flex w-full justify-between gap-2 border-b border-zinc-100 px-3 py-2.5 text-left text-sm last:border-0 active:bg-zinc-50')}
                  >
                    <span className="truncate"><span className="text-zinc-400">{l.department} › </span>{l.name}</span>
                    <span className="num shrink-0 text-xs text-zinc-400">{formatGBP(remainingById.get(l.id) ?? 0, true)}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <details className="text-sm">
          <summary className="cursor-pointer text-zinc-500">Supplier, date, VAT</summary>
          <div className="mt-3 space-y-3">
            <div><Label>Supplier</Label><TextInput value={supplier} onChange={(e) => setSupplier(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Date</Label><TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
              <div>
                <Label>Status</Label>
                <Segmented value={status} options={[{ value: 'paid', label: 'Paid' }, { value: 'committed', label: 'Committed' }]} onChange={setStatus} />
              </div>
            </div>
            <div>
              <Label>VAT in the amount</Label>
              <Segmented value={String(vat)} options={[{ value: '0', label: 'None' }, { value: '5', label: '5%' }, { value: '20', label: '20%' }]} onChange={(v) => setVat(Number(v))} />
            </div>
          </div>
        </details>

        <ErrorNote error={add.error} />
        <Button size="lg" className="w-full" disabled={amount <= 0 || add.isPending} onClick={save}>
          {add.isPending ? 'Saving…' : `Log ${amount > 0 ? formatGBP(amount) : 'spend'}`}
        </Button>
      </div>
    </Sheet>
  )
}
