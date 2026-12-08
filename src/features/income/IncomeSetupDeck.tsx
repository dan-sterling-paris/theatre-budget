import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { breakEven, generatePerformances, perfsPerWeek, weekAt } from '../../calc/income'
import { StepDeck } from '../../components/StepDeck'
import { Chips, cx, ErrorNote, Label, MoneyInput, NumberInput, Segmented, TextInput, Toggle } from '../../components/ui'
import { useSaveIncome, type IncomePatch } from '../../lib/api'
import { shortDate } from '../../lib/dates'
import { formatGBP } from '../../lib/money'
import { timeline } from '../../lib/timeline'
import type { DealType, IncomeLine, Royalty } from '../../lib/types'
import { useShowCtx } from '../shows/context'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function DayPicker({ value, onChange }: { value: number[]; onChange: (d: number[]) => void }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort())}
          className={cx('h-11 rounded-xl text-xs ring-1', value.includes(d) ? 'bg-accent text-white ring-accent' : 'bg-white ring-zinc-200')}
        >
          {DAYS[d]}
        </button>
      ))}
    </div>
  )
}

type RoyRow = Pick<Royalty, 'name' | 'pct' | 'base'>
type IncRow = Pick<IncomeLine, 'name' | 'amount_pence' | 'received'>

export const STEP = { capacity: 0, price: 1, pattern: 2, vat: 3, deal: 4, royalties: 5, other: 6, coprod: 7, sold: 8 }

export function IncomeSetupDeck() {
  const ctx = useShowCtx()
  const { show, royalties, incomeLines, performances, totals } = ctx
  const nav = useNavigate()
  const [params] = useSearchParams()
  const save = useSaveIncome()
  const [v, setV] = useState<IncomePatch>({
    capacity: show.capacity, avg_ticket_pence: show.avg_ticket_pence, sold_pct: show.sold_pct, ticket_vat: show.ticket_vat,
    booking_fee_pct: show.booking_fee_pct, perf_pattern: show.perf_pattern, first_perf: show.first_perf, deal_type: show.deal_type,
    venue_pct: show.venue_pct, venue_min_pence: show.venue_min_pence, producer_guarantee_pence: show.producer_guarantee_pence,
    guarantee_fee_pence: show.guarantee_fee_pence, guarantee_per: show.guarantee_per, coprod_share_pct: show.coprod_share_pct,
  })
  const [roys, setRoys] = useState<RoyRow[]>(royalties.length ? royalties.map(({ name, pct, base }) => ({ name, pct, base })) : [])
  const [incs, setIncs] = useState<IncRow[]>(incomeLines.map(({ name, amount_pence, received }) => ({ name, amount_pence, received })))
  const set = (p: Partial<IncomePatch>) => setV((o) => ({ ...o, ...p }))

  const draftShow = { ...show, ...v }
  const t = timeline(draftShow)
  const planned = generatePerformances(v.perf_pattern, t.firstPerf, t.closing)
  const inputs = { show: draftShow, royalties: roys, otherIncome: incs, preTotal: totals.preTotal, weeklyRunning: totals.weekly, ttrCredit: ctx.ttr.towardsRecoup }
  const week = weekAt(draftShow, v.sold_pct, roys, totals.weekly)
  const be = useMemo(() => (v.capacity && v.avg_ticket_pence ? breakEven(inputs) : null), [JSON.stringify(v), JSON.stringify(roys), JSON.stringify(incs), totals.preTotal, totals.weekly]) // eslint-disable-line react-hooks/exhaustive-deps

  async function finish() {
    await save.mutateAsync({ show, patch: v, royalties: roys, income: incs, performances })
    nav('../income', { replace: true })
  }

  const deal = (d: DealType, title: string, sub: string) => (
    <button type="button" onClick={() => set({ deal_type: d })} className={cx('w-full rounded-2xl p-4 text-left ring-1', v.deal_type === d ? 'bg-accent-soft ring-accent' : 'bg-white ring-zinc-200')}>
      <div className="font-medium">{title}</div>
      <div className="text-xs text-zinc-500">{sub}</div>
    </button>
  )

  return (
    <StepDeck
      title="Income setup"
      exitTo="../income"
      initial={Number(params.get('step') ?? 0)}
      busy={save.isPending}
      finishLabel="Save income"
      onFinish={finish}
      steps={[
        {
          title: 'How many seats?',
          sub: 'Sellable capacity per performance.',
          canNext: v.capacity > 0,
          body: <NumberInput value={v.capacity} onChange={(capacity) => set({ capacity: Math.max(0, Math.round(capacity)) })} suffix="seats" />,
        },
        {
          title: 'Average ticket price',
          sub: 'What an average seat sells for, inc VAT (after discounts and concessions).',
          canNext: v.avg_ticket_pence > 0,
          body: <MoneyInput autoFocus value={v.avg_ticket_pence} onChange={(avg_ticket_pence) => set({ avg_ticket_pence })} />,
        },
        {
          title: 'When are the performances?',
          sub: `${perfsPerWeek(v.perf_pattern)} a week · ${planned.length} in the run`,
          body: (
            <div className="space-y-4">
              <div><Label>Evenings</Label><DayPicker value={v.perf_pattern.eve} onChange={(eve) => set({ perf_pattern: { ...v.perf_pattern, eve } })} /></div>
              <div><Label>Matinées</Label><DayPicker value={v.perf_pattern.mat} onChange={(mat) => set({ perf_pattern: { ...v.perf_pattern, mat } })} /></div>
              <div>
                <Label hint={t.firstPerf && !v.first_perf ? 'from the timeline' : undefined}>First performance</Label>
                <TextInput type="date" value={v.first_perf ?? t.firstPerf ?? ''} onChange={(e) => set({ first_perf: e.target.value || null })} />
                {!t.start && <p className="mt-1 text-xs text-amber-700">Add a start date in Show settings to place performances on dates.</p>}
                {t.closing && <p className="mt-1 text-xs text-zinc-500">Runs to {shortDate(t.closing)}.</p>}
              </div>
            </div>
          ),
        },
        {
          title: 'VAT and box office charges',
          body: (
            <div className="space-y-4">
              <div className="rounded-xl bg-white px-3 ring-1 ring-zinc-200">
                <Toggle checked={v.ticket_vat} onChange={(ticket_vat) => set({ ticket_vat })} label="Tickets carry 20% VAT" hint="Net box office (NBOR) = gross ÷ 1.2" />
              </div>
              <div>
                <Label hint="% of NBOR: card and ticketing commission">Box office charges</Label>
                <NumberInput value={v.booking_fee_pct} onChange={(booking_fee_pct) => set({ booking_fee_pct })} suffix="%" />
              </div>
            </div>
          ),
        },
        {
          title: "What's the venue deal?",
          body: (
            <div className="space-y-3">
              {deal('split', 'Box office split', 'The venue takes a % of NBOR, often with a weekly minimum')}
              {v.deal_type === 'split' && (
                <div className="grid grid-cols-2 gap-3 px-1">
                  <div><Label>Venue's share</Label><NumberInput value={v.venue_pct} onChange={(venue_pct) => set({ venue_pct })} suffix="%" /></div>
                  <div><Label hint="per week">Venue minimum</Label><MoneyInput value={v.venue_min_pence} onChange={(venue_min_pence) => set({ venue_min_pence })} /></div>
                  <div className="col-span-2"><Label hint="optional, per week">Guaranteed to you</Label><MoneyInput value={v.producer_guarantee_pence} onChange={(producer_guarantee_pence) => set({ producer_guarantee_pence })} /></div>
                </div>
              )}
              {deal('hire', 'Straight hire', 'You pay a hire fee (a budget line) and keep the box office')}
              {deal('guarantee', 'Guarantee / fee', 'The venue pays you a fixed fee and keeps the box office')}
              {v.deal_type === 'guarantee' && (
                <div className="grid grid-cols-2 gap-3 px-1">
                  <div><Label>Fee</Label><MoneyInput value={v.guarantee_fee_pence} onChange={(guarantee_fee_pence) => set({ guarantee_fee_pence })} /></div>
                  <div><Label>Per</Label><Segmented value={v.guarantee_per} onChange={(guarantee_per) => set({ guarantee_per })} options={[{ value: 'week', label: 'Week' }, { value: 'run', label: 'Run' }]} /></div>
                </div>
              )}
            </div>
          ),
        },
        {
          title: 'Royalties',
          sub: 'Weekly, as a % of box office. Author, director, designers…',
          blank: roys.length === 0,
          body: (
            <div className="space-y-2">
              {roys.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_5rem_auto_auto] items-center gap-2">
                  <TextInput placeholder="Who" value={r.name} onChange={(e) => setRoys(roys.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <NumberInput value={r.pct} onChange={(pct) => setRoys(roys.map((x, j) => (j === i ? { ...x, pct } : x)))} suffix="%" />
                  <button type="button" className="h-12 rounded-xl bg-white px-2 text-xs ring-1 ring-zinc-200" onClick={() => setRoys(roys.map((x, j) => (j === i ? { ...x, base: x.base === 'nbor' ? 'gbor' : 'nbor' } : x)))}>
                    {r.base.toUpperCase()}
                  </button>
                  <button type="button" aria-label="Remove" className="h-12 w-8 text-zinc-400" onClick={() => setRoys(roys.filter((_, j) => j !== i))}>✕</button>
                </div>
              ))}
              <button type="button" className="h-11 w-full rounded-xl border border-dashed border-zinc-300 text-sm text-accent" onClick={() => setRoys([...roys, { name: '', pct: 0, base: 'nbor' }])}>+ Add royalty</button>
              {roys.length > 0 && <p className="text-xs text-zinc-400">Tap NBOR/GBOR to switch what it's a % of.</p>}
            </div>
          ),
        },
        {
          title: 'Other income',
          sub: 'Grants, sponsorship, co-producer contributions. These reduce the amount to recoup.',
          blank: incs.length === 0,
          body: (
            <div className="space-y-2">
              {incs.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_8rem_auto] items-center gap-2">
                  <TextInput placeholder="Source" value={r.name} onChange={(e) => setIncs(incs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <MoneyInput value={r.amount_pence} onChange={(amount_pence) => setIncs(incs.map((x, j) => (j === i ? { ...x, amount_pence } : x)))} />
                  <button type="button" aria-label="Remove" className="h-12 w-8 text-zinc-400" onClick={() => setIncs(incs.filter((_, j) => j !== i))}>✕</button>
                </div>
              ))}
              <button type="button" className="h-11 w-full rounded-xl border border-dashed border-zinc-300 text-sm text-accent" onClick={() => setIncs([...incs, { name: '', amount_pence: 0, received: false }])}>+ Add income</button>
            </div>
          ),
        },
        {
          title: 'Is it a co-production?',
          sub: 'Your share of the final profit or loss.',
          body: (
            <div className="space-y-3">
              <Chips options={['100%', '75%', '50%', '25%']} value={`${v.coprod_share_pct}%`} onChange={(c) => set({ coprod_share_pct: Number(c.replace('%', '')) })} />
              <NumberInput value={v.coprod_share_pct} onChange={(coprod_share_pct) => set({ coprod_share_pct })} suffix="%" />
            </div>
          ),
        },
        {
          title: 'How well will it sell?',
          sub: 'Your projection for the budget. Entered box office replaces it as the run goes on.',
          body: (
            <div className="space-y-5">
              <div className="text-center">
                <div className="num text-5xl font-semibold">{v.sold_pct}%</div>
                <div className="text-sm text-zinc-500">{Math.round((v.capacity * v.sold_pct) / 100)} of {v.capacity} seats a show</div>
              </div>
              <input data-nodrag type="range" min={0} max={100} step={5} value={v.sold_pct} onChange={(e) => set({ sold_pct: Number(e.target.value) })} className="w-full accent-[var(--color-accent)]" />
              <div className="grid grid-cols-2 gap-2 text-sm">
                <Stat label="Weekly profit" value={formatGBP(week.profit, true)} bad={week.profit < 0} />
                <Stat label="Weekly break-even" value={be?.weeklyPct == null ? 'Not at 100%' : `${be.weeklyPct}%`} />
                <Stat label="Recoup in the run" value={be?.recoupPct == null ? 'Not at 100%' : `${be.recoupPct}%`} />
                <Stat label="Producer's weekly share" value={formatGBP(week.producer, true)} />
              </div>
              <ErrorNote error={save.error} />
            </div>
          ),
        },
      ]}
    />
  )
}

function Stat({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-3 ring-1 ring-zinc-200">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className={cx('num text-lg font-semibold', bad && 'text-red-600')}>{value}</div>
    </div>
  )
}
