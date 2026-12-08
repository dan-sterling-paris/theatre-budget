import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { recoupmentSchedule, runSummary, weekAt } from '../../calc/income'
import { Button, Card, cx, Empty, Header, Page } from '../../components/ui'
import { useToggleIncomeReceived } from '../../lib/api'
import { formatGBP } from '../../lib/money'
import { useShowCtx } from '../shows/context'

const DEAL = { split: 'Box office split', hire: 'Straight hire', guarantee: 'Guarantee / fee' }

export function IncomePage() {
  const { show, runInputs, run, breakEven, royalties, incomeLines, totals, ttr } = useShowCtx()
  const [sold, setSold] = useState(show.sold_pct)
  const toggle = useToggleIncomeReceived(show.id)
  const at = useMemo(() => (run ? runSummary(runInputs, sold) : null), [runInputs, sold, run])
  const week = useMemo(() => weekAt(show, sold, royalties, totals.weekly), [show, sold, royalties, totals.weekly])
  const schedule = useMemo(() => (run ? recoupmentSchedule(runInputs, run.recoupable) : []), [runInputs, run])

  if (!run || !at) {
    return (
      <>
        <Header title="Income & recoupment" back=".." />
        <Empty title="Set up income" action={<Link to="setup"><Button>Start</Button></Link>}>
          Seats, average price, performance pattern, venue deal and royalties. A few cards, then you'll see break-even and the recoupment schedule.
        </Empty>
      </>
    )
  }

  const dealLine =
    show.deal_type === 'split'
      ? `Venue ${show.venue_pct}%${show.venue_min_pence ? `, min ${formatGBP(show.venue_min_pence, true)}/wk` : ''}${show.producer_guarantee_pence ? ` · you're guaranteed ${formatGBP(show.producer_guarantee_pence, true)}/wk` : ''}`
      : show.deal_type === 'guarantee'
        ? `${formatGBP(show.guarantee_fee_pence, true)} per ${show.guarantee_per}`
        : 'Hire is in the budget; you keep the box office'

  return (
    <>
      <Header title="Income & recoupment" back=".." right={<Link to="setup"><Button variant="ghost">Edit</Button></Link>} />
      <Page className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium">If it sells</span>
            <span className="num text-2xl font-semibold">{sold}%</span>
          </div>
          <input type="range" min={0} max={100} step={5} value={sold} onChange={(e) => setSold(Number(e.target.value))} className="w-full accent-[var(--color-accent)]" aria-label="Percent sold" />
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Big label="Net over the run" value={at.net} />
            <Big label={show.coprod_share_pct < 100 ? `Your ${show.coprod_share_pct}% share` : 'Weekly profit'} value={show.coprod_share_pct < 100 ? at.yourShare : week.profit} />
          </div>
          <p className="text-xs text-zinc-500">
            {at.recoupWeek ? `Recoups in running week ${at.recoupWeek} of ${Math.ceil(totals.runningWeeks)}.` : 'Does not recoup within the run.'}
            {run.weeks.some((w) => w.perfs && runInputs.performances?.some((p) => p.entered)) && ' Uses entered box office so far.'}
          </p>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card>
            <div className="text-xs text-zinc-500">Weekly break-even</div>
            <div className="num text-2xl font-semibold">{breakEven?.weeklyPct == null ? '—' : `${breakEven.weeklyPct}%`}</div>
            <div className="text-[11px] text-zinc-400">covers running costs</div>
          </Card>
          <Card>
            <div className="text-xs text-zinc-500">Recoup in the run</div>
            <div className="num text-2xl font-semibold">{breakEven?.recoupPct == null ? '—' : `${breakEven.recoupPct}%`}</div>
            <div className="text-[11px] text-zinc-400">pays back {formatGBP(run.recoupable, true)}</div>
          </Card>
        </div>

        <Card className="num space-y-1 text-sm">
          <div className="mb-1 font-medium">A week at {sold}%</div>
          <Row label={`Gross (${week.perfs} perfs)`} value={week.gross} />
          <Row label="Net box office (NBOR)" value={week.nbor} />
          {show.deal_type !== 'hire' && <Row label={show.deal_type === 'split' ? 'Venue share' : 'Venue keeps'} value={-week.venue} />}
          {week.charges > 0 && <Row label={`Box office charges ${show.booking_fee_pct}%`} value={-week.charges} />}
          <Row label="Producer's share" value={week.producer} strong />
          {week.royalties > 0 && <Row label="Royalties" value={-week.royalties} />}
          <Row label="Weekly running costs" value={-week.running} />
          <div className="flex justify-between border-t border-zinc-100 pt-2 text-base font-semibold">
            <span>Weekly profit</span>
            <span className={week.profit < 0 ? 'text-red-600' : ''}>{formatGBP(week.profit)}</span>
          </div>
        </Card>

        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-zinc-700">Recoupment schedule</h2>
          <Card className="overflow-x-auto p-0">
            <table className="num w-full min-w-[34rem] text-right text-xs">
              <thead className="text-zinc-500">
                <tr className="border-b border-zinc-100">
                  <th className="px-3 py-2 text-left font-medium">Sold</th>
                  <th className="px-2 font-medium">NBOR/wk</th>
                  <th className="px-2 font-medium">Profit/wk</th>
                  <th className="px-2 font-medium">Weeks to recoup</th>
                  <th className="px-3 font-medium">Over the run</th>
                </tr>
              </thead>
              <tbody>
                {schedule.map((r) => (
                  <tr key={r.pct} className={cx('border-b border-zinc-50 last:border-0', r.pct === Math.round(sold / 10) * 10 && 'bg-accent-soft')}>
                    <td className="px-3 py-2 text-left font-medium">{r.pct}%</td>
                    <td className="px-2">{formatGBP(r.nbor, true)}</td>
                    <td className={cx('px-2', r.profit < 0 && 'text-red-600')}>{formatGBP(r.profit, true)}</td>
                    <td className="px-2">{r.weeksToRecoup == null ? '—' : r.weeksToRecoup}</td>
                    <td className={cx('px-3', r.runProfit < 0 && 'text-red-600')}>{formatGBP(r.runProfit, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="mt-1 px-1 text-[11px] text-zinc-400">Full weeks at {show.capacity} seats × {week.perfs} performances × {formatGBP(show.avg_ticket_pence)}. To recoup: pre-production + contingency{run.otherIncome ? ' − other income' : ''}{run.ttr ? ' − TTR' : ''} = {formatGBP(run.recoupable, true)}.</p>
        </section>

        {ttr.enabled && (
          <Card className="num space-y-1 text-sm">
            <div className="mb-1 flex items-baseline justify-between">
              <span className="font-medium">Theatre Tax Relief (estimate)</span>
              <Link to="../settings" className="text-xs text-accent">Settings</Link>
            </div>
            <Row label="Core expenditure (qualifying pre-production)" value={ttr.core} />
            <Row label="UK core expenditure" value={ttr.ukCore} />
            <Row label="Cap (share of core that can qualify)" value={ttr.cap} />
            <Row label="Qualifying" value={ttr.qualifying} strong />
            <div className="flex justify-between border-t border-zinc-100 pt-2 text-base font-semibold">
              <span>{show.ttr_touring ? 'Touring' : 'Non-touring'} rate {ttr.rate}%</span>
              <span className="text-emerald-700">{formatGBP(ttr.credit)}</span>
            </div>
            <p className="text-xs text-zinc-400">
              {show.ttr_in_recoup ? 'Reduces the amount to recoup.' : 'Not counted towards recoupment (switch in show settings).'} Assumes the loss is surrendered for a payable credit.
            </p>
            {ttr.notes.map((n) => <p key={n} className="text-xs text-amber-700">{n}</p>)}
          </Card>
        )}

        <Link to="setup?step=4" className="block">
          <Card><div className="text-xs text-zinc-500">Venue deal</div><div className="font-medium">{DEAL[show.deal_type]}</div><div className="text-sm text-zinc-500">{dealLine}</div></Card>
        </Link>

        <Link to="setup?step=5" className="block">
          <Card>
            <div className="mb-1 text-xs text-zinc-500">Royalties</div>
            {royalties.length === 0 ? <div className="text-sm text-zinc-400">None</div> : royalties.map((r) => (
              <div key={r.id} className="num flex justify-between text-sm"><span>{r.name}</span><span className="text-zinc-500">{r.pct}% of {r.base.toUpperCase()}</span></div>
            ))}
          </Card>
        </Link>

        <Card>
          <div className="mb-1 flex justify-between text-xs text-zinc-500"><span>Other income</span><Link to="setup?step=6" className="text-accent">Edit</Link></div>
          {incomeLines.length === 0 ? <div className="text-sm text-zinc-400">None</div> : incomeLines.map((l) => (
            <button key={l.id} onClick={() => toggle.mutate({ id: l.id, received: !l.received })} className="num flex w-full items-center justify-between py-1 text-left text-sm">
              <span>{l.name} <span className={cx('ml-1 rounded-full px-2 py-0.5 text-[10px]', l.received ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500')}>{l.received ? 'received' : 'expected'}</span></span>
              <span>{formatGBP(l.amount_pence, true)}</span>
            </button>
          ))}
        </Card>
      </Page>
    </>
  )
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={cx('flex justify-between', strong ? 'font-medium text-zinc-900' : 'text-zinc-600')}>
      <span>{label}</span>
      <span className={value < 0 ? 'text-zinc-500' : ''}>{formatGBP(value)}</span>
    </div>
  )
}

function Big({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-zinc-50 p-3">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className={cx('num text-xl font-semibold', value < 0 ? 'text-red-600' : 'text-emerald-700')}>{formatGBP(value, true)}</div>
    </div>
  )
}
