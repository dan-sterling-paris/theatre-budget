import { Link } from 'react-router-dom'
import { Button, Card, Header, Page, ProgressBar, RowLink } from '../../components/ui'
import { missingMasterLines, useMaster } from '../../lib/api'
import { shortDate } from '../../lib/dates'
import { formatGBP } from '../../lib/money'
import { useShowCtx } from './context'

export function ShowOverview() {
  const { show, lines, totals } = useShowCtx()
  const master = useMaster()
  const toDecide = lines.filter((l) => l.decision === 'pending' || l.decision === 'later').length
  const newLines = master.data ? missingMasterLines(master.data, lines).length : 0
  const spentPct = totals.total ? Math.round((totals.actual / totals.total) * 100) : 0
  const dates = [show.first_preview && `Previews ${shortDate(show.first_preview)}`, show.closing && `Closes ${shortDate(show.closing)}`].filter(Boolean).join(' · ')

  return (
    <>
      <Header
        title={show.title}
        sub={[show.venue, dates].filter(Boolean).join(' · ') || show.scale}
        back="/"
        right={<Link to="settings" className="flex h-10 w-10 items-center justify-center rounded-full text-lg text-zinc-500 hover:bg-zinc-100" aria-label="Show settings">⚙︎</Link>}
      />
      <Page className="space-y-4">
        <Card>
          <div className="text-xs uppercase tracking-wide text-zinc-500">Remaining</div>
          <div className={`num mt-1 text-4xl font-semibold ${totals.remaining < 0 ? 'text-red-600' : ''}`}>{formatGBP(totals.remaining, true)}</div>
          <div className="mt-3"><ProgressBar value={totals.actual} max={totals.total} /></div>
          <div className="num mt-2 flex justify-between text-sm text-zinc-500">
            <span>Spent {formatGBP(totals.actual, true)} ({spentPct}%)</span>
            <span>Budget {formatGBP(totals.total, true)}</span>
          </div>
          <div className="mt-1 text-xs text-zinc-400">
            {show.vat_registered ? 'VAT registered: figures ex VAT' : 'Not VAT registered: figures inc VAT'} · includes {show.contingency_pct}% contingency
          </div>
        </Card>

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

        <Card className="py-2">
          {totals.departments.length === 0 ? (
            <div className="py-6 text-center text-sm text-zinc-500">Nothing budgeted yet. Swipe through the deck to build it.</div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {totals.departments.map((d) => (
                <RowLink key={d.department} to={`review#${encodeURIComponent(d.department)}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{d.department}</span>
                      <span className={`num ${d.remaining < 0 ? 'text-red-600' : 'text-zinc-500'}`}>{formatGBP(d.remaining, true)} left</span>
                    </div>
                    <div className="mt-2"><ProgressBar value={d.actual} max={d.budget} /></div>
                    <div className="num mt-1 text-xs text-zinc-400">{formatGBP(d.actual, true)} of {formatGBP(d.budget, true)}</div>
                  </div>
                </RowLink>
              ))}
              <div className="num flex justify-between px-1 py-3 text-sm text-zinc-500">
                <span>Contingency ({show.contingency_pct}%)</span>
                <span>{formatGBP(totals.contingency, true)}</span>
              </div>
              {totals.unallocated > 0 && (
                <div className="num flex justify-between px-1 py-3 text-sm text-zinc-500">
                  <span>Spend not on a line</span>
                  <span>{formatGBP(totals.unallocated, true)}</span>
                </div>
              )}
            </div>
          )}
        </Card>
        <Link to="review"><Button variant="secondary" className="w-full">See every line</Button></Link>
      </Page>
    </>
  )
}
