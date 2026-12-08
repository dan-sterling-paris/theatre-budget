import { useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useParams } from 'react-router-dom'
import { breakEven, incomeReady, runSummary, type RunInputs } from '../../calc/income'
import { showTotals } from '../../calc/totals'
import { ttrEstimate } from '../../calc/ttr'
import { cx, Empty, ErrorNote, RowLink, Sheet, Spinner } from '../../components/ui'
import { useExpenses, useIncomeLines, useLines, usePerformances, useRoyalties, useSettings, useShow } from '../../lib/api'
import { BoxOfficeSheet } from '../boxoffice/BoxOfficeSheet'
import { QuickExpenseSheet } from '../expenses/QuickExpenseSheet'
import { orderLines, type ShowCtx } from './context'

export function ShowLayout() {
  const { showId } = useParams()
  // Step-by-step flows take the whole screen.
  const focus = useLocation().pathname.endsWith('/income/setup')
  const show = useShow(showId)
  const lines = useLines(show.data?.current_version_id)
  const expenses = useExpenses(showId)
  const perfs = usePerformances(showId)
  const royalties = useRoyalties(showId)
  const income = useIncomeLines(showId)
  const settings = useSettings()
  const [quick, setQuick] = useState<{ open: boolean; lineId?: string }>({ open: false })
  const [bo, setBo] = useState<{ open: boolean; perfId?: string }>({ open: false })
  const [chooser, setChooser] = useState(false)
  const [more, setMore] = useState(false)

  const ordered = useMemo(() => orderLines(lines.data ?? []), [lines.data])
  const totals = useMemo(
    () => (show.data && settings.data ? showTotals(ordered, expenses.data ?? [], settings.data, show.data) : null),
    [ordered, expenses.data, settings.data, show.data],
  )
  const ttr = useMemo(
    () => (show.data && settings.data ? ttrEstimate(ordered, settings.data, show.data, perfs.data?.length || undefined) : null),
    [ordered, settings.data, show.data, perfs.data],
  )
  const runInputs: RunInputs | null = useMemo(
    () =>
      show.data && totals && ttr
        ? {
            show: show.data, royalties: royalties.data ?? [], otherIncome: income.data ?? [], preTotal: totals.preTotal,
            weeklyRunning: totals.weekly, performances: perfs.data ?? [], ttrCredit: ttr.towardsRecoup,
          }
        : null,
    [show.data, totals, royalties.data, income.data, perfs.data, ttr],
  )
  const ready = show.data ? incomeReady(show.data) : false
  const run = useMemo(() => (runInputs && ready ? runSummary(runInputs) : null), [runInputs, ready])
  const be = useMemo(() => (runInputs && ready ? breakEven(runInputs) : null), [runInputs, ready])

  const error = show.error || lines.error || expenses.error || settings.error || perfs.error || royalties.error || income.error
  if (error) return <div className="p-4"><ErrorNote error={error} /></div>
  if (!show.data || !settings.data || !totals || !ttr || !runInputs || lines.isLoading || expenses.isLoading) return <Spinner />
  if (!show.data.current_version_id) return <Empty title="This show has no budget version." />

  const ctx: ShowCtx = {
    show: show.data,
    lines: ordered,
    expenses: expenses.data ?? [],
    performances: perfs.data ?? [],
    royalties: royalties.data ?? [],
    incomeLines: income.data ?? [],
    settings: settings.data,
    totals,
    ttr,
    runInputs,
    run,
    breakEven: be,
    quickAdd: (lineId) => setQuick({ open: true, lineId }),
    enterBoxOffice: (perfId) => setBo({ open: true, perfId }),
  }

  const tab = ({ isActive }: { isActive: boolean }) =>
    cx('flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px]', isActive ? 'text-accent font-medium' : 'text-zinc-500')

  return (
    <>
      <Outlet context={ctx} />
      {!focus && <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-2xl items-stretch">
          <NavLink to="." end className={tab}><span className="text-lg">◎</span>Overview</NavLink>
          <NavLink to="build" className={tab}><span className="text-lg">⇆</span>Build</NavLink>
          <button onClick={() => setChooser(true)} className="flex flex-1 items-center justify-center" aria-label="Add">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-2xl text-white shadow-lg">+</span>
          </button>
          <NavLink to="boxoffice" className={tab}><span className="text-lg">🎟</span>Box office</NavLink>
          <button onClick={() => setMore(true)} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-zinc-500"><span className="text-lg">⋯</span>More</button>
        </div>
      </nav>}

      <Sheet open={chooser} onClose={() => setChooser(false)} title="Add">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => { setChooser(false); ctx.quickAdd() }} className="flex h-28 flex-col items-center justify-center gap-1 rounded-2xl bg-white ring-1 ring-zinc-200 active:scale-95">
            <span className="text-2xl">£</span><span className="font-medium">Log spend</span>
          </button>
          <button onClick={() => { setChooser(false); ctx.enterBoxOffice() }} className="flex h-28 flex-col items-center justify-center gap-1 rounded-2xl bg-white ring-1 ring-zinc-200 active:scale-95">
            <span className="text-2xl">🎟</span><span className="font-medium">Box office</span><span className="text-xs text-zinc-400">tonight's figures</span>
          </button>
        </div>
      </Sheet>

      <Sheet open={more} onClose={() => setMore(false)} title={show.data.title}>
        <div className="divide-y divide-zinc-100 rounded-2xl bg-white px-3 ring-1 ring-zinc-200" onClick={(e) => (e.target as HTMLElement).closest('a') && setMore(false)}>
          {[
            ['review', 'Full budget', 'Every line, pre-production and running'],
            ['income', 'Income & recoupment', 'Deal, royalties, break-even'],
            ['company', 'Company', 'One person per line'],
            ['spend', 'Spend', 'Everything logged'],
            ['export', 'Export', 'Excel and PDF'],
            ['share', 'Share', 'Live read-only link, no login needed'],
            ['settings', 'Show settings', 'Timeline, VAT, contingency'],
          ].map(([to, label, hint]) => (
            <div key={to}>
              <RowLink to={to}>
                <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-zinc-400">{hint}</span></span>
              </RowLink>
            </div>
          ))}
        </div>
      </Sheet>

      <QuickExpenseSheet ctx={ctx} open={quick.open} lineId={quick.lineId} onClose={() => setQuick({ open: false })} />
      <BoxOfficeSheet ctx={ctx} open={bo.open} perfId={bo.perfId} onClose={() => setBo({ open: false })} />
    </>
  )
}
