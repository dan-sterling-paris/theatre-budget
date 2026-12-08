import { useMemo, useState } from 'react'
import { NavLink, Outlet, useParams } from 'react-router-dom'
import { showTotals } from '../../calc/totals'
import { cx, Empty, ErrorNote, Spinner } from '../../components/ui'
import { useExpenses, useLines, useSettings, useShow } from '../../lib/api'
import { QuickExpenseSheet } from '../expenses/QuickExpenseSheet'
import { orderLines, type ShowCtx } from './context'

export function ShowLayout() {
  const { showId } = useParams()
  const show = useShow(showId)
  const lines = useLines(show.data?.current_version_id)
  const expenses = useExpenses(showId)
  const settings = useSettings()
  const [quick, setQuick] = useState<{ open: boolean; lineId?: string }>({ open: false })

  const ordered = useMemo(() => orderLines(lines.data ?? []), [lines.data])
  const totals = useMemo(
    () => (show.data && settings.data ? showTotals(ordered, expenses.data ?? [], settings.data, show.data) : null),
    [ordered, expenses.data, settings.data, show.data],
  )

  const error = show.error || lines.error || expenses.error || settings.error
  if (error) return <div className="p-4"><ErrorNote error={error} /></div>
  if (!show.data || !settings.data || !totals || lines.isLoading || expenses.isLoading) return <Spinner />
  if (!show.data.current_version_id) return <Empty title="This show has no budget version." />

  const ctx: ShowCtx = {
    show: show.data,
    lines: ordered,
    expenses: expenses.data ?? [],
    settings: settings.data,
    totals,
    quickAdd: (lineId) => setQuick({ open: true, lineId }),
  }

  const tab = ({ isActive }: { isActive: boolean }) =>
    cx('flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px]', isActive ? 'text-accent font-medium' : 'text-zinc-500')

  return (
    <>
      <Outlet context={ctx} />
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-2xl items-stretch">
          <NavLink to="." end className={tab}><span className="text-lg">◎</span>Overview</NavLink>
          <NavLink to="build" className={tab}><span className="text-lg">⇆</span>Build</NavLink>
          <button onClick={() => ctx.quickAdd()} className="flex flex-1 items-center justify-center" aria-label="Log an expense">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-2xl text-white shadow-lg">+</span>
          </button>
          <NavLink to="spend" className={tab}><span className="text-lg">£</span>Spend</NavLink>
          <NavLink to="company" className={tab}><span className="text-lg">☺</span>Company</NavLink>
        </div>
      </nav>
      <QuickExpenseSheet ctx={ctx} open={quick.open} lineId={quick.lineId} onClose={() => setQuick({ open: false })} />
    </>
  )
}
