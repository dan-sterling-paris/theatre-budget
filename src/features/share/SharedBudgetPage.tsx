import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { runSummary, weekAt } from '../../calc/income'
import { TimelineBar } from '../../components/Timeline'
import { cx, ErrorNote, Spinner } from '../../components/ui'
import { fetchSharedBudget } from '../../lib/api'
import { shortDate } from '../../lib/dates'
import { formatGBP } from '../../lib/money'
import { fmtWeeks } from '../../lib/timeline'
import { accountCodes } from '../../master/masterText'
import { detailRows, money, qtyText } from '../../export/detailRows'
import { sharedView, type SharedView } from './shareUtil'

const g = (p: number) => formatGBP(p, true)
const DEAL = { split: 'Box office split', hire: 'Straight hire', guarantee: 'Guarantee / fee' }

/** The public, read-only view of a show's budget. No login: the token in the URL is the key. */
export function SharedBudgetPage() {
  const { token = '' } = useParams()
  const q = useQuery({
    queryKey: ['shared', token],
    queryFn: async () => {
      const raw = await fetchSharedBudget(token)
      return raw ? sharedView(raw) : null
    },
    refetchInterval: 60_000,
  })

  if (q.isLoading) return <Spinner />
  if (q.error) return <Shell><ErrorNote error={q.error} /></Shell>
  if (!q.data) {
    return (
      <Shell>
        <div className="py-24 text-center">
          <div className="text-lg font-semibold">This link isn't available</div>
          <p className="mt-1 text-sm text-zinc-500">It has been turned off or doesn't exist. Ask whoever sent it for a new one.</p>
        </div>
      </Shell>
    )
  }
  return <Budget v={q.data} updated={q.dataUpdatedAt} />
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">{children}</div>
}

function Budget({ v, updated }: { v: SharedView; updated: number }) {
  const { show, totals, ttr, run, breakEven, sections } = v
  const [busy, setBusy] = useState(false)
  const codes = useMemo(() => accountCodes(v.lines), [v.lines])
  const pdfAllowed = sections.summary && sections.income && sections.ttr

  async function pdf(full: boolean) {
    setBusy(true)
    try {
      const [{ exportData }, { buildPdf }] = await Promise.all([import('../../export/data'), import('../../export/pdf')])
      const blob = buildPdf(exportData(v), full)
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement('a'), { href: url, download: `${show.title} ${full ? 'budget' : 'summary'}.pdf` })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } finally {
      setBusy(false)
    }
  }

  const tiles: [string, string, string?][] = []
  if (sections.summary) {
    tiles.push(['Capitalisation', g(totals.capitalisation), `pre-production + ${show.reserve_weeks} weeks running`])
    tiles.push(['Weekly running', g(totals.weekly), `× ${fmtWeeks(totals.runningWeeks)} weeks`])
    tiles.push(['Whole run', g(totals.total), 'pre-production + running'])
  }
  if (sections.ttr && ttr.enabled) tiles.push(['Theatre Tax Relief (est.)', g(ttr.credit), `${ttr.rate}% of qualifying spend`])
  if (sections.income && run) {
    tiles.push([`Net at ${show.sold_pct}% sold`, g(run.net), run.recoupWeek ? `recoups in running week ${run.recoupWeek}` : 'does not recoup in the run'])
    tiles.push(['Break-even', breakEven?.weeklyPct == null ? '—' : `${breakEven.weeklyPct}%`, breakEven?.recoupPct == null ? '' : `${breakEven.recoupPct}% to recoup`])
  }

  return (
    <div className="min-h-full bg-white">
      <div className="h-1.5 bg-accent print:hidden" />
      <Shell>
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-accent">Budget{v.label ? ` · ${v.label}` : ''}</div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{show.title}</h1>
            <p className="mt-1 text-sm text-zinc-500">
              {[show.venue, show.scale, show.vat_registered ? 'ex VAT' : 'inc VAT'].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 print:hidden">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-700">● Live · updated {new Date(updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
            {pdfAllowed && (
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => pdf(false)} className="rounded-lg px-3 py-1.5 text-sm ring-1 ring-zinc-200 hover:bg-zinc-50">PDF summary</button>
                {sections.detail && <button disabled={busy} onClick={() => pdf(true)} className="rounded-lg px-3 py-1.5 text-sm ring-1 ring-zinc-200 hover:bg-zinc-50">PDF full</button>}
              </div>
            )}
          </div>
        </header>

        <div className="mt-5 max-w-xl"><TimelineBar value={show} firstPerf={show.first_perf} /></div>

        {tiles.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {tiles.map(([k, val, sub]) => (
              <div key={k} className="rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200/70">
                <div className="text-xs text-zinc-500">{k}</div>
                <div className={cx('num mt-1 text-2xl font-semibold', val.startsWith('-') && 'text-red-600')}>{val}</div>
                {sub && <div className="mt-0.5 text-[11px] text-zinc-400">{sub}</div>}
              </div>
            ))}
          </div>
        )}

        {sections.summary && <TopSheet v={v} codes={codes} />}
        {sections.detail && <Detail v={v} codes={codes} />}
        {sections.income && <Income v={v} />}
        {sections.ttr && ttr.enabled && <TtrSection v={v} />}
        {sections.boxoffice && <BoxOffice v={v} />}
        {sections.spend && <Spend v={v} />}

        <footer className="mt-12 border-t border-zinc-100 pt-4 text-xs text-zinc-400">
          Read-only view shared by the producer. Figures are live and subject to change.{v.hideNames ? ' Company members are not named.' : ''}
        </footer>
      </Shell>
    </div>
  )
}

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="mt-10 break-inside-avoid-page">
      <h2 className="text-lg font-semibold">{title}</h2>
      {sub && <p className="text-sm text-zinc-500">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Table({ head, rows, foot, right = [], minWidth, groups }: {
  head: ReactNode[]; rows: ReactNode[][]; foot?: ReactNode[][]; right?: number[]; minWidth?: string
  /** Column groups: a hairline and a gap before each, with a label row above. */
  groups?: { start: number; span: number; label: string }[]
}) {
  const starts = (groups ?? []).map((g) => g.start)
  const align = (i: number) => cx(right.includes(i) ? 'text-right' : 'text-left', starts.includes(i) && 'border-l border-zinc-200 !pl-5')
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-zinc-200">
      <table className="num w-full text-sm" style={{ minWidth }}>
        <thead className="bg-zinc-50 text-xs text-zinc-500">
          {groups && (
            <tr className="text-[10px] uppercase tracking-wider text-zinc-400">
              {head.map((_, i) => {
                const g = groups.find((x) => x.start === i)
                if (g) return <th key={i} colSpan={g.span} className="border-l border-zinc-200 px-3 pt-2 pb-0 text-center font-medium">{g.label}</th>
                if (groups.some((x) => i > x.start && i < x.start + x.span)) return null
                return <th key={i} />
              })}
            </tr>
          )}
          <tr>{head.map((h, i) => <th key={i} className={cx('whitespace-nowrap px-3 py-2 font-medium', align(i))}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, j) => (
            <tr key={j} className="border-t border-zinc-100">
              {r.map((c, i) => <td key={i} className={cx('max-w-[18rem] truncate whitespace-nowrap px-3 py-1.5', align(i))}>{c}</td>)}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot className="bg-zinc-50 font-semibold">
            {foot.map((r, j) => <tr key={j} className="border-t border-zinc-200">{r.map((c, i) => <td key={i} className={cx('whitespace-nowrap px-3 py-2', align(i))}>{c}</td>)}</tr>)}
          </tfoot>
        )}
      </table>
    </div>
  )
}

type Codes = ReturnType<typeof accountCodes>

function TopSheet({ v, codes }: { v: SharedView; codes: Codes }) {
  const { totals, show } = v
  return (
    <Section title="Top sheet">
      <div className="grid gap-4 lg:grid-cols-2">
        <Table
          head={['Account', 'Pre-production', 'Amount']}
          right={[2]}
          rows={totals.departments.map((d) => [codes.dept.get(d.department), d.department, g(d.pre)])}
          foot={[
            ['', 'Sub-total', g(totals.preSubtotal)],
            ['', `Contingency ${show.contingency_pct}%`, g(totals.contingency)],
            ['', 'Pre-production total', g(totals.preTotal)],
          ]}
        />
        <Table
          head={['Account', 'Running', 'Weekly', `× ${fmtWeeks(totals.runningWeeks)} wks`]}
          right={[2, 3]}
          rows={totals.departments.map((d) => [codes.dept.get(d.department), d.department, g(d.weekly), g(d.lines.reduce((a, l) => a + (l.line.decision === 'include' ? l.b.running : 0), 0))])}
          foot={[
            ['', 'Total', g(totals.weekly), g(totals.running)],
            ['', `Capitalisation (+ ${show.reserve_weeks} wks running)`, '', g(totals.capitalisation)],
            ['', 'Whole run', '', g(totals.total)],
          ]}
        />
      </div>
    </Section>
  )
}

function Detail({ v, codes }: { v: SharedView; codes: Codes }) {
  const rows = detailRows(v.totals, codes, v.settings)
  const rate = (p: number | undefined) => (p ? formatGBP(p, p % 100 === 0) : '')
  const sep = 'border-l border-zinc-200 pl-5'
  const num = "px-2.5 py-1.5 text-right whitespace-nowrap"
  return (
    <Section title="Budget detail" sub="Each line shows Qty × Rate × X, then holiday pay, employer's NI, pension and VAT where they apply; the = row is the line's total. Pre-production is one-off; weekly running is per week, × the running weeks.">
      <div className="overflow-x-auto rounded-xl ring-1 ring-zinc-200">
        <table className="num w-full text-[13px]" style={{ minWidth: '62rem' }}>
          <thead className="bg-zinc-50 text-xs text-zinc-500">
            <tr className="text-[10px] uppercase tracking-wider text-zinc-400">
              <th colSpan={3} />
              <th colSpan={4} className="border-l border-zinc-200 px-3 pt-2 text-center font-medium">Pre-production</th>
              <th colSpan={4} className="border-l border-zinc-200 px-3 pt-2 text-center font-medium">Weekly running</th>
              <th colSpan={3} className="border-l border-zinc-200 px-3 pt-2 text-center font-medium">Whole run</th>
            </tr>
            <tr>
              {['Account', 'Department', 'Detail'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}
              {['Qty', 'Rate', 'X', 'Total', 'Qty', 'Rate', 'X', 'Per week', 'Over run', 'Actual', 'Remaining'].map((h, i) => (
                <th key={i} className={cx('whitespace-nowrap px-3 py-2 text-right font-medium', [0, 4, 8].includes(i) && sep)}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.filter((r) => r.kind !== 'grand').map((r, i) => {
              if (r.kind === 'line') {
                return (
                  <tr key={i} className="border-t border-zinc-100">
                    <td className="px-3 py-1.5 text-zinc-400">{r.account}</td>
                    <td className="max-w-[12rem] truncate px-3 py-1.5 text-zinc-500">{r.department}</td>
                    <td className="max-w-[18rem] truncate px-3 py-1.5">{r.detail}</td>
                    <td className={cx(num, sep)}>{qtyText(r.preQty)}</td><td className={num}>{rate(r.preRate)}</td><td className={num}>{qtyText(r.preX)}</td><td className={cx(num, 'font-semibold')}>{money(r.pre)}</td>
                    <td className={cx(num, sep)}>{qtyText(r.runQty)}</td><td className={num}>{rate(r.runRate)}</td><td className={num}>{qtyText(r.runX)}</td><td className={cx(num, 'font-semibold')}>{money(r.weekly)}</td>
                    <td className={cx(num, sep)}>{money(r.over)}</td><td className={num}>{money(r.actual)}</td><td className={num}>{money(r.remaining)}</td>
                  </tr>
                )
              }
              const tone = r.kind === 'part' ? 'text-xs italic text-zinc-500' : r.kind === 'total' ? 'font-semibold' : 'bg-zinc-50 font-semibold'
              const rule = r.kind === 'total' ? 'border-t border-zinc-300' : ''
              return (
                <tr key={i} className={cx(r.kind === 'subtotal' ? 'border-t border-zinc-200' : r.kind === 'part' ? '' : 'border-t border-transparent', tone)}>
                  <td className="px-3 py-1">{r.kind === 'subtotal' ? r.account : ''}</td>
                  <td colSpan={2} className={cx('truncate py-1 pr-3', r.kind === 'subtotal' ? 'pl-3' : 'pl-8')}>{r.detail}</td>
                  <td colSpan={3} className={sep} /><td className={cx(num, 'py-1', rule)}>{money(r.pre)}</td>
                  <td colSpan={3} className={sep} /><td className={cx(num, 'py-1', rule)}>{money(r.weekly)}</td>
                  <td className={cx(num, 'py-1', sep, rule)}>{money(r.over)}</td><td className={cx(num, 'py-1')}>{money(r.actual)}</td><td className={cx(num, 'py-1')}>{money(r.remaining)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="bg-zinc-100 font-semibold">
            {rows.filter((r) => r.kind === 'grand').map((r, i) => (
              <tr key={i} className="border-t-2 border-zinc-300">
                <td /><td colSpan={2} className="px-3 py-2">Total</td>
                <td colSpan={3} className={sep} /><td className={num}>{money(r.pre)}</td>
                <td colSpan={3} className={sep} /><td className={num}>{money(r.weekly)}</td>
                <td className={cx(num, sep)}>{money(r.over)}</td><td className={num}>{money(r.actual)}</td><td className={num}>{money(r.remaining)}</td>
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
    </Section>
  )
}

function Income({ v }: { v: SharedView }) {
  const { show, run, schedule, runInputs, royalties, incomeLines } = v
  const [sold, setSold] = useState(show.sold_pct)
  const at = useMemo(() => (run ? runSummary(runInputs, sold) : null), [run, runInputs, sold])
  if (!run || !at) return <Section title="Income & recoupment"><p className="text-sm text-zinc-500">Income hasn't been set up yet.</p></Section>
  const week = weekAt(show, sold, royalties, v.totals.weekly)
  const deal =
    show.deal_type === 'split' ? `Venue ${show.venue_pct}%${show.venue_min_pence ? `, minimum ${g(show.venue_min_pence)}/wk` : ''}${show.producer_guarantee_pence ? `; ${g(show.producer_guarantee_pence)}/wk guaranteed to the producer` : ''}`
      : show.deal_type === 'guarantee' ? `${g(show.guarantee_fee_pence)} per ${show.guarantee_per}` : 'Hire fee in the budget; the producer keeps the box office'
  return (
    <Section title="Income & recoupment" sub={`${show.capacity} seats · average ticket ${formatGBP(show.avg_ticket_pence)} · ${DEAL[show.deal_type]}: ${deal}`}>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="rounded-xl p-4 ring-1 ring-zinc-200">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium">If it sells</span>
            <span className="num text-2xl font-semibold">{sold}%</span>
          </div>
          <input type="range" min={0} max={100} step={5} value={sold} onChange={(e) => setSold(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-accent)] print:hidden" aria-label="Percent sold" />
          <div className="num mt-3 space-y-1 text-sm">
            <Row k={`Gross a week (${week.perfs} perfs)`} v={week.gross} />
            <Row k="Net box office (NBOR)" v={week.nbor} />
            {show.deal_type !== 'hire' && <Row k="Venue" v={-week.venue} />}
            {week.charges > 0 && <Row k="Box office charges" v={-week.charges} />}
            {week.royalties > 0 && <Row k="Royalties" v={-week.royalties} />}
            <Row k="Running costs" v={-week.running} />
            <Row k="Weekly profit" v={week.profit} strong />
            <div className="border-t border-zinc-100 pt-1" />
            <Row k="To recoup" v={at.recoupable} />
            <Row k="Net over the run" v={at.net} strong />
            {show.coprod_share_pct < 100 && <Row k={`Producer's ${show.coprod_share_pct}% share`} v={at.yourShare} />}
          </div>
        </div>
        <Table
          head={['Sold', 'NBOR / wk', 'Profit / wk', 'Weeks to recoup', 'Over the run']}
          right={[1, 2, 3, 4]}
          rows={schedule.map((r) => [
            <b>{r.pct}%</b>, g(r.nbor), <span className={r.profit < 0 ? 'text-red-600' : ''}>{g(r.profit)}</span>,
            r.weeksToRecoup == null ? '—' : r.weeksToRecoup, <span className={r.runProfit < 0 ? 'text-red-600' : ''}>{g(r.runProfit)}</span>,
          ])}
        />
      </div>
      {(royalties.length > 0 || incomeLines.length > 0) && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {royalties.length > 0 && <Table head={['Royalty', 'Rate']} right={[1]} rows={royalties.map((r) => [r.name, `${r.pct}% of ${r.base.toUpperCase()}`])} />}
          {incomeLines.length > 0 && <Table head={['Other income', 'Amount']} right={[1]} rows={incomeLines.map((l) => [l.name, g(l.amount_pence)])} />}
        </div>
      )}
    </Section>
  )
}

function TtrSection({ v }: { v: SharedView }) {
  const { ttr, show, settings } = v
  return (
    <Section title="Theatre Tax Relief (estimate)" sub={`${show.ttr_touring ? 'Touring' : 'Non-touring'} rate ${ttr.rate}%. ${show.ttr_in_recoup ? 'Counted towards recoupment.' : 'Not counted towards recoupment.'}`}>
      <div className="max-w-md">
        <Table
          head={['', 'Amount']}
          right={[1]}
          rows={[
            ['Core expenditure (qualifying pre-production)', g(ttr.core)],
            ['UK core expenditure', g(ttr.ukCore)],
            [`Cap (${settings.ttr_cap_pct}% of core)`, g(ttr.cap)],
            ['Qualifying', g(ttr.qualifying)],
          ]}
          foot={[[`Estimated credit (${ttr.rate}%)`, g(ttr.credit)]]}
        />
      </div>
    </Section>
  )
}

function BoxOffice({ v }: { v: SharedView }) {
  const entered = v.performances.filter((p) => p.entered)
  return (
    <Section title="Box office to date" sub={entered.length ? `${entered.length} of ${v.performances.length} performances entered` : 'No performances entered yet.'}>
      {entered.length > 0 && (
        <Table
          head={['Date', 'Performance', 'Sold', 'Comps', 'Takings']}
          right={[2, 3, 4]}
          rows={entered.map((p) => [shortDate(p.perf_date), p.kind === 'mat' ? 'Matinée' : 'Evening', `${p.sold}/${p.capacity ?? v.show.capacity}`, p.comps, g(p.gross_pence)])}
          foot={[['Total', '', entered.reduce((a, p) => a + p.sold, 0), '', g(entered.reduce((a, p) => a + p.gross_pence, 0))]]}
        />
      )}
    </Section>
  )
}

function Spend({ v }: { v: SharedView }) {
  const { totals } = v
  return (
    <Section title="Spend to date" sub="Actual spend against the budget for the whole run.">
      <Table
        head={['Department', 'Budget', 'Spent', 'Remaining']}
        right={[1, 2, 3]}
        rows={totals.departments.map((d) => [d.department, g(d.budget), g(d.actual), <span className={d.remaining < 0 ? 'text-red-600' : ''}>{g(d.remaining)}</span>])}
        foot={[['Total', g(totals.total), g(totals.actual), g(totals.remaining)]]}
      />
    </Section>
  )
}

function Row({ k, v, strong }: { k: string; v: number; strong?: boolean }) {
  return (
    <div className={cx('flex justify-between', strong ? 'font-semibold text-zinc-900' : 'text-zinc-600')}>
      <span>{k}</span>
      <span className={v < 0 && strong ? 'text-red-600' : ''}>{formatGBP(v)}</span>
    </div>
  )
}
