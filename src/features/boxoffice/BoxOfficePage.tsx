import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { projectedPerfGross } from '../../calc/income'
import { Button, Card, Empty, Header, Label, Page, Segmented, Sheet, TextInput } from '../../components/ui'
import { useAddPerformance, useDeletePerformance } from '../../lib/api'
import { shortDate, today } from '../../lib/dates'
import { formatGBP } from '../../lib/money'
import { daysBetween, timeline } from '../../lib/timeline'
import type { Performance } from '../../lib/types'
import { useShowCtx } from '../shows/context'
import { perfLabel } from './BoxOfficeSheet'

export function BoxOfficePage() {
  const { show, performances, enterBoxOffice, run } = useShowCtx()
  const add = useAddPerformance(show.id)
  const del = useDeletePerformance(show.id)
  const [adding, setAdding] = useState(false)
  const [newDate, setNewDate] = useState(today())
  const [newKind, setNewKind] = useState<'eve' | 'mat'>('eve')
  const t = timeline(show)

  const entered = performances.filter((p) => p.entered)
  const actual = entered.reduce((a, p) => a + p.gross_pence, 0)
  const projectedForEntered = entered.reduce((a, p) => a + projectedPerfGross(show, show.sold_pct, p.capacity), 0)
  const sold = entered.reduce((a, p) => a + p.sold, 0)
  const seats = entered.reduce((a, p) => a + (p.capacity ?? show.capacity), 0)

  const weeks = useMemo(() => {
    const m = new Map<number, Performance[]>()
    for (const p of performances) {
      const w = t.techStart ? Math.floor(daysBetween(t.techStart, p.perf_date) / 7) : 0
      m.set(w, [...(m.get(w) ?? []), p])
    }
    return [...m].sort((a, b) => a[0] - b[0])
  }, [performances, t.techStart])

  if (!performances.length) {
    return (
      <>
        <Header title="Box office" back=".." />
        <Empty title="No performances yet" action={<Link to="../income/setup"><Button>Set up income</Button></Link>}>
          Set the capacity, average ticket price and weekly pattern, and every performance in your timeline appears here for nightly figures.
        </Empty>
      </>
    )
  }

  return (
    <>
      <Header title="Box office" sub={`${entered.length} of ${performances.length} performances entered`} back=".." right={<Button variant="ghost" onClick={() => setAdding(true)}>+ Perf</Button>} />
      <Page className="space-y-4">
        <Card className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-xs text-zinc-500">Takings to date</div>
            <div className="num text-2xl font-semibold">{formatGBP(actual, true)}</div>
            <div className={`num text-xs ${actual >= projectedForEntered ? 'text-emerald-600' : 'text-red-600'}`}>
              {actual >= projectedForEntered ? '+' : ''}{formatGBP(actual - projectedForEntered, true)} vs {show.sold_pct}% projection
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Capacity sold</div>
            <div className="num text-2xl font-semibold">{seats ? Math.round((sold / seats) * 100) : 0}%</div>
            <div className="num text-xs text-zinc-400">{sold} of {seats} seats</div>
          </div>
          {run && <div className="col-span-2 border-t border-zinc-100 pt-2 text-xs text-zinc-500">Forecast for the run: <span className="num font-medium text-zinc-800">{formatGBP(run.gross, true)}</span> gross, using actuals so far.</div>}
        </Card>

        {weeks.map(([w, ps]) => {
          const wkActual = ps.filter((p) => p.entered).reduce((a, p) => a + p.gross_pence, 0)
          return (
            <section key={w}>
              <div className="mb-2 flex items-baseline justify-between px-1 text-sm">
                <span className="font-semibold text-zinc-700">{w < t.techWeeks ? 'Tech & previews' : `Week ${w - t.techWeeks + 1}`} <span className="font-normal text-zinc-400">· w/c {shortDate(ps[0].perf_date)}</span></span>
                <span className="num text-zinc-500">{wkActual ? formatGBP(wkActual, true) : ''}</span>
              </div>
              <Card className="divide-y divide-zinc-100 p-0">
                {ps.map((p) => {
                  const cap = p.capacity ?? show.capacity
                  return (
                    <button key={p.id} onClick={() => enterBoxOffice(p.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-zinc-50">
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm ${p.perf_date === today() ? 'font-semibold text-accent' : ''}`}>{perfLabel(p)}</div>
                        <div className="num text-xs text-zinc-400">{p.entered ? `${p.sold}/${cap} sold${p.comps ? ` · ${p.comps} comps` : ''}` : 'not entered'}</div>
                      </div>
                      <div className={`num text-sm ${p.entered ? 'font-medium' : 'text-zinc-300'}`}>{p.entered ? formatGBP(p.gross_pence, true) : formatGBP(projectedPerfGross(show, show.sold_pct, p.capacity), true)}</div>
                    </button>
                  )
                })}
              </Card>
            </section>
          )
        })}
        <p className="px-1 text-xs text-zinc-400">Grey figures are the {show.sold_pct}% projection. Change the pattern in Income → Edit setup; entered figures are kept.</p>
      </Page>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a performance">
        <div className="space-y-3">
          <div><Label>Date</Label><TextInput type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} /></div>
          <Segmented value={newKind} onChange={setNewKind} options={[{ value: 'eve', label: 'Evening' }, { value: 'mat', label: 'Matinée' }]} />
          <Button className="w-full" disabled={!newDate || add.isPending} onClick={() => add.mutate({ perf_date: newDate, kind: newKind }, { onSuccess: () => setAdding(false) })}>Add</Button>
          {performances.filter((p) => !p.entered && p.perf_date === newDate).map((p) => (
            <Button key={p.id} variant="danger" className="w-full" onClick={() => del.mutate(p.id)}>Remove {perfLabel(p)}</Button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
