import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, ErrorNote, Label, MoneyInput, NumberInput, Sheet } from '../../components/ui'
import { useUpdatePerformance } from '../../lib/api'
import { today } from '../../lib/dates'
import { formatGBP } from '../../lib/money'
import type { Performance } from '../../lib/types'
import type { ShowCtx } from '../shows/context'

export function perfLabel(p: Pick<Performance, 'perf_date' | 'kind'>) {
  const d = new Date(p.perf_date + 'T00:00:00')
  return `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${p.kind === 'mat' ? 'Matinée' : 'Evening'}`
}

/** Today's performance (or the next one not yet entered). */
export function defaultPerf(perfs: Performance[]): Performance | undefined {
  const t = today()
  const todays = perfs.filter((p) => p.perf_date === t)
  return todays.find((p) => !p.entered) ?? todays[0] ?? perfs.find((p) => !p.entered && p.perf_date >= t) ?? [...perfs].reverse().find((p) => p.perf_date <= t)
}

export function BoxOfficeSheet({ ctx, open, perfId, onClose }: { ctx: ShowCtx; open: boolean; perfId?: string; onClose: () => void }) {
  const { show, performances } = ctx
  const update = useUpdatePerformance(show.id)
  const [id, setId] = useState<string | undefined>()
  const perf = useMemo(() => performances.find((p) => p.id === id), [performances, id])
  const [sold, setSold] = useState(0)
  const [comps, setComps] = useState(0)
  const [gross, setGross] = useState(0)

  useEffect(() => {
    if (open) setId(perfId ?? defaultPerf(performances)?.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, perfId])
  useEffect(() => {
    if (!perf) return
    setSold(perf.sold); setComps(perf.comps); setGross(perf.gross_pence); update.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perf?.id])

  const idx = performances.findIndex((p) => p.id === id)
  const cap = perf?.capacity ?? show.capacity
  const suggested = sold * show.avg_ticket_pence

  async function save() {
    if (!perf) return
    await update.mutateAsync({ id: perf.id, patch: { sold, comps, gross_pence: gross, entered: true } })
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Box office">
      {!perf ? (
        <div className="space-y-3 text-sm text-zinc-600">
          <p>There are no performances yet. Set up income (capacity, prices and the weekly pattern) and the performances are created from your timeline.</p>
          <Link to="income/setup" onClick={onClose}><Button className="w-full">Set up income</Button></Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-white px-2 py-2 ring-1 ring-zinc-200">
            <button className="h-10 w-10 rounded-full text-xl text-zinc-500 disabled:opacity-30" disabled={idx <= 0} onClick={() => setId(performances[idx - 1].id)} aria-label="Previous performance">‹</button>
            <div className="text-center">
              <div className="font-medium">{perfLabel(perf)}</div>
              <div className="text-xs text-zinc-400">{perf.entered ? 'Entered · editing' : `${cap} seats`}</div>
            </div>
            <button className="h-10 w-10 rounded-full text-xl text-zinc-500 disabled:opacity-30" disabled={idx >= performances.length - 1} onClick={() => setId(performances[idx + 1].id)} aria-label="Next performance">›</button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label hint={cap ? `${Math.round((sold / cap) * 100)}%` : undefined}>Tickets sold</Label><NumberInput value={sold} onChange={(n) => setSold(Math.max(0, Math.round(n)))} /></div>
            <div><Label>Comps</Label><NumberInput value={comps} onChange={(n) => setComps(Math.max(0, Math.round(n)))} /></div>
          </div>
          <div>
            <Label hint="gross, inc VAT">Takings</Label>
            <MoneyInput value={gross} onChange={setGross} />
            {suggested > 0 && suggested !== gross && (
              <button className="mt-1 px-1 text-xs text-accent" onClick={() => setGross(suggested)}>Use {sold} × {formatGBP(show.avg_ticket_pence)} = {formatGBP(suggested)}</button>
            )}
          </div>
          <ErrorNote error={update.error} />
          <Button size="lg" className="w-full" disabled={update.isPending} onClick={save}>{update.isPending ? 'Saving…' : 'Save'}</Button>
        </div>
      )}
    </Sheet>
  )
}
