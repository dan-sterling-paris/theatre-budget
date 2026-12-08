import { Link } from 'react-router-dom'
import { Button, Card, Header, Page, ProgressBar, RowLink } from '../../components/ui'
import { TimelineBar } from '../../components/Timeline'
import { missingMasterLines, useMaster } from '../../lib/api'
import { formatGBP } from '../../lib/money'
import { useShowCtx } from './context'

export function ShowOverview() {
  const { show, lines, totals, run, breakEven, ttr } = useShowCtx()
  const master = useMaster()
  const toDecide = lines.filter((l) => l.decision === 'pending' || l.decision === 'later').length
  const newLines = master.data ? missingMasterLines(master.data, lines).length : 0
  const spentPct = totals.total ? Math.round((totals.actual / totals.total) * 100) : 0

  return (
    <>
      <Header
        title={show.title}
        sub={[show.venue, show.scale].filter(Boolean).join(' · ')}
        back="/"
        right={<Link to="settings" className="flex h-10 w-10 items-center justify-center rounded-full text-lg text-zinc-500 hover:bg-zinc-100" aria-label="Show settings">⚙︎</Link>}
      />
      <Page className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <div className="text-xs text-zinc-500">Capitalisation</div>
            <div className="num text-2xl font-semibold">{formatGBP(totals.capitalisation, true)}</div>
            <div className="text-[11px] text-zinc-400">pre-prod + {show.reserve_weeks} wks running</div>
          </Card>
          <Card>
            <div className="text-xs text-zinc-500">Weekly running</div>
            <div className="num text-2xl font-semibold">{formatGBP(totals.weekly, true)}</div>
            <div className="text-[11px] text-zinc-400">× {totals.runningWeeks} weeks</div>
          </Card>
          {ttr.enabled && (
            <Link to="income" className="col-span-2 block">
              <Card className="flex items-center justify-between py-3">
                <div>
                  <div className="text-xs text-zinc-500">Theatre Tax Relief (est.)</div>
                  <div className="text-[11px] text-zinc-400">{ttr.rate}% of {formatGBP(ttr.qualifying, true)} qualifying{show.ttr_in_recoup ? ' · counted towards recoupment' : ''}</div>
                </div>
                <div className="num text-xl font-semibold text-emerald-700">{formatGBP(ttr.credit, true)}</div>
              </Card>
            </Link>
          )}
        </div>

        {toDecide > 0 && (
          <Link to="build" className="block">
            <Card className="flex items-center justify-between bg-accent text-white ring-0">
              <div>
                <div className="font-semibold">Keep building</div>
                <div className="text-sm text-white/80">{toDecide} card{toDecide === 1 ? '' : 's'} to go through</div>
              </div>
              <span className="text-2xl">→</span>
            </Card>
          </Link>
        )}
        {newLines > 0 && (
          <Link to="settings" className="block">
            <Card className="text-sm"><span className="font-medium">{newLines} new master list line{newLines === 1 ? '' : 's'}</span> <span className="text-zinc-500">aren't in this budget yet. Add them as cards →</span></Card>
          </Link>
        )}

        <Link to="income" className="block">
          {run ? (
            <Card className="grid grid-cols-3 gap-2">
              <div>
                <div className="text-xs text-zinc-500">Net at {show.sold_pct}%</div>
                <div className={`num text-lg font-semibold ${run.net < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{formatGBP(run.net, true)}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Break-even</div>
                <div className="num text-lg font-semibold">{breakEven?.weeklyPct == null ? '—' : `${breakEven.weeklyPct}%`}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">Recoup at</div>
                <div className="num text-lg font-semibold">{breakEven?.recoupPct == null ? '—' : `${breakEven.recoupPct}%`}</div>
              </div>
            </Card>
          ) : (
            <Card className="text-sm"><span className="font-medium">Set up income</span> <span className="text-zinc-500">to see break-even and the recoupment schedule →</span></Card>
          )}
        </Link>

        <Card>
          <div className="flex items-baseline justify-between">
            <span className="text-xs uppercase tracking-wide text-zinc-500">Remaining over the run</span>
            <span className="num text-xs text-zinc-400">{spentPct}% spent</span>
          </div>
          <div className={`num mt-1 text-3xl font-semibold ${totals.remaining < 0 ? 'text-red-600' : ''}`}>{formatGBP(totals.remaining, true)}</div>
          <div className="mt-3"><ProgressBar value={totals.actual} max={totals.total} /></div>
          <div className="num mt-2 flex justify-between text-xs text-zinc-500">
            <span>Spent {formatGBP(totals.actual, true)}</span>
            <span>Whole run {formatGBP(totals.total, true)}</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">{show.vat_registered ? 'VAT registered: ex VAT' : 'Not VAT registered: inc VAT'} · {show.contingency_pct}% contingency on pre-production</div>
        </Card>

        <Card><TimelineBar value={show} firstPerf={show.first_perf} /></Card>

        <Card className="py-2">
          {totals.departments.length === 0 ? (
            <div className="py-6 text-center text-sm text-zinc-500">Nothing budgeted yet. Swipe through the deck to build it.</div>
          ) : (
            <div className="divide-y divide-zinc-100">
              <div className="num grid grid-cols-[1fr_auto_auto] gap-3 px-1 pt-2 pb-1 text-[11px] text-zinc-400"><span>Department</span><span className="w-20 text-right">Pre-prod</span><span className="w-20 text-right">Weekly</span></div>
              {totals.departments.map((d) => (
                <RowLink key={d.department} to={`review#${encodeURIComponent(d.department)}`}>
                  <div className="min-w-0 flex-1">
                    <div className="num grid grid-cols-[1fr_auto_auto] gap-3 text-sm">
                      <span className="truncate font-medium">{d.department}</span>
                      <span className="w-20 text-right text-zinc-600">{formatGBP(d.pre, true)}</span>
                      <span className="w-20 text-right text-zinc-600">{formatGBP(d.weekly, true)}</span>
                    </div>
                    {d.actual > 0 && <div className="mt-2"><ProgressBar value={d.actual} max={d.budget} /></div>}
                  </div>
                </RowLink>
              ))}
              <div className="num grid grid-cols-[1fr_auto_auto] gap-3 px-1 py-3 text-sm text-zinc-500">
                <span>Contingency ({show.contingency_pct}%)</span>
                <span className="w-20 text-right">{formatGBP(totals.contingency, true)}</span>
                <span className="w-20" />
              </div>
              <div className="num grid grid-cols-[1fr_auto_auto] gap-3 px-1 py-3 text-sm font-semibold">
                <span>Total</span>
                <span className="w-20 text-right">{formatGBP(totals.preTotal, true)}</span>
                <span className="w-20 text-right">{formatGBP(totals.weekly, true)}</span>
              </div>
            </div>
          )}
        </Card>
        <div className="grid grid-cols-2 gap-3">
          <Link to="review"><Button variant="secondary" className="w-full">Every line</Button></Link>
          <Link to="export"><Button variant="secondary" className="w-full">Export</Button></Link>
        </div>
      </Page>
    </>
  )
}
