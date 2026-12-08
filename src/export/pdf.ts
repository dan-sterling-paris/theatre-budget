import { jsPDF } from 'jspdf'
import autoTable, { type RowInput } from 'jspdf-autotable'
import { shortDate } from '../lib/dates'
import { formatGBP } from '../lib/money'
import type { ExportData } from './data'

const ACCENT: [number, number, number] = [79, 70, 229]
const MUTED: [number, number, number] = [113, 113, 122]
const g = (p: number) => formatGBP(p, true)

/** Budget summary (and optionally full detail) as a PDF for investors, funders and boards. */
export function buildPdf(d: ExportData, full: boolean): Blob {
  const { show, t, totals, run, breakEven } = d
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const M = 40
  let y = M

  const lastY = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const heading = (text: string) => {
    if (y > 740) { doc.addPage(); y = M }
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(20)
    doc.text(text, M, y)
    y += 8
  }
  const table = (head: string[], body: RowInput[], opts: { right?: number[]; foot?: RowInput[] } = {}) => {
    autoTable(doc, {
      startY: y,
      head: [head],
      body,
      foot: opts.foot,
      margin: { left: M, right: M },
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: { top: 3, bottom: 3, left: 4, right: 4 }, textColor: 30 },
      headStyles: { fontStyle: 'bold', textColor: MUTED, lineWidth: { bottom: 0.5 }, lineColor: 200 },
      footStyles: { fontStyle: 'bold', textColor: 20, lineWidth: { top: 0.5 }, lineColor: 120 },
      columnStyles: Object.fromEntries((opts.right ?? []).map((i) => [i, { halign: 'right' }])),
      didParseCell: (h) => { if (opts.right?.includes(h.column.index)) h.cell.styles.halign = 'right' },
    })
    y = lastY() + 22
  }

  // ---------- header ----------
  doc.setFillColor(...ACCENT).rect(0, 0, W, 6, 'F')
  doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(20)
  doc.text(show.title, M, (y += 14))
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...MUTED)
  const sub = [show.venue, show.scale, t.start && `Rehearsals ${shortDate(t.start)}`, t.firstPerf && `first performance ${shortDate(t.firstPerf)}`, t.closing && `closes ${shortDate(t.closing)}`].filter(Boolean).join(' · ')
  doc.text(sub, M, (y += 16))
  doc.text(`Budget summary · ${d.generated} · subject to change · ${show.vat_registered ? 'ex VAT' : 'inc VAT'}`, M, (y += 13))
  y += 24

  // ---------- headline numbers ----------
  const tiles: [string, string][] = [
    ['Capitalisation', g(totals.capitalisation)],
    ['Weekly running', g(totals.weekly)],
    ['Whole run', g(totals.total)],
  ]
  if (run) {
    tiles.push([`Net at ${show.sold_pct}% sold`, g(run.net)])
    tiles.push(['Weekly break-even', breakEven?.weeklyPct == null ? 'n/a' : `${breakEven.weeklyPct}%`])
    tiles.push(['Recoups at', breakEven?.recoupPct == null ? 'n/a' : `${breakEven.recoupPct}%`])
  }
  const tw = (W - 2 * M - 10 * 2) / 3
  tiles.forEach(([k, v], i) => {
    const x = M + (i % 3) * (tw + 10)
    const ty = y + Math.floor(i / 3) * 58
    doc.setDrawColor(228).setFillColor(250, 250, 250).roundedRect(x, ty, tw, 48, 6, 6, 'FD')
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...MUTED).text(k.toUpperCase(), x + 10, ty + 16)
    doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(20).text(v, x + 10, ty + 37)
  })
  y += Math.ceil(tiles.length / 3) * 58 + 20

  // ---------- top sheet ----------
  heading('Pre-production budget')
  table(
    ['Account', 'Department', 'Amount'],
    totals.departments.map((dt) => [d.codes.dept.get(dt.department) ?? '', dt.department, g(dt.pre)]),
    {
      right: [2],
      foot: [
        ['', 'Sub-total', g(totals.preSubtotal)],
        ['', `Contingency (${show.contingency_pct}%)`, g(totals.contingency)],
        ['', 'Pre-production total', g(totals.preTotal)],
      ],
    },
  )
  heading(`Running budget · ${totals.runningWeeks} running weeks`)
  table(
    ['Account', 'Department', 'Weekly', 'Over the run'],
    totals.departments.map((dt) => [d.codes.dept.get(dt.department) ?? '', dt.department, g(dt.weekly), g(dt.lines.reduce((a, l) => a + l.b.running, 0))]),
    {
      right: [2, 3],
      foot: [
        ['', 'Total', g(totals.weekly), g(totals.running)],
        ['', `Capitalisation (pre-production + ${show.reserve_weeks} weeks running)`, '', g(totals.capitalisation)],
        ['', 'Whole run', '', g(totals.total)],
      ],
    },
  )

  // ---------- income ----------
  if (run && d.schedule.length) {
    heading('Recoupment schedule (a full week at each level)')
    table(
      ['Sold', 'Gross/wk', 'NBOR/wk', "Producer's share", 'Royalties', 'Running', 'Profit/wk', 'Weeks to recoup', 'Over the run'],
      d.schedule.map((r) => [`${r.pct}%`, g(r.gross), g(r.nbor), g(r.producer), g(r.royalties), g(r.running), g(r.profit), r.weeksToRecoup == null ? '-' : String(r.weeksToRecoup), g(r.runProfit)]),
      { right: [1, 2, 3, 4, 5, 6, 7, 8] },
    )
    heading(`Forecast for the run at ${show.sold_pct}% sold`)
    const deal =
      show.deal_type === 'split' ? `Box office split: venue ${show.venue_pct}%${show.venue_min_pence ? `, minimum ${g(show.venue_min_pence)}/wk` : ''}`
        : show.deal_type === 'hire' ? 'Straight hire (hire fee in the budget)' : `Guarantee: ${g(show.guarantee_fee_pence)} per ${show.guarantee_per}`
    table(
      ['', 'Amount'],
      [
        [`${run.perfCount} performances · ${show.capacity} seats · average ${formatGBP(show.avg_ticket_pence)}`, ''],
        ['Gross box office', g(run.gross)],
        [`Producer's share (${deal})`, g(run.producerTotal)],
        ['Royalties', g(-run.royaltiesTotal)],
        ['Running costs', g(-run.runningTotal)],
        [`To recoup (pre-production + contingency${run.otherIncome ? ` - other income ${g(run.otherIncome)}` : ''})`, g(-run.recoupable)],
      ],
      {
        right: [1],
        foot: [
          ['Net over the run', g(run.net)],
          ...(show.coprod_share_pct < 100 ? [[`Your share (${show.coprod_share_pct}%)`, g(run.yourShare)]] : []),
          ['Recoups', run.recoupWeek ? `in running week ${run.recoupWeek}` : 'not within the run'],
        ],
      },
    )
    if (d.royalties.length) table(['Royalty', 'Rate'], d.royalties.map((r) => [r.name, `${r.pct}% of ${r.base.toUpperCase()}`]), { right: [1] })
    if (d.incomeLines.length) table(['Other income', 'Amount'], d.incomeLines.map((l) => [`${l.name}${l.received ? ' (received)' : ''}`, g(l.amount_pence)]), { right: [1] })
  }

  // ---------- full detail ----------
  if (full) {
    doc.addPage()
    y = M
    doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(20).text('Budget detail', M, (y += 6))
    y += 20
    for (const dt of totals.departments) {
      heading(`${d.codes.dept.get(dt.department) ?? ''}  ${dt.department}`)
      table(
        ['Account', 'Line', 'Pre-production', 'Weekly', 'Over run', 'Actual', 'Remaining'],
        dt.lines.map((l) => {
          const preCalc = l.pre ? `${l.line.pre_qty} x ${g(l.line.pre_rate_pence)} x ${l.b.preX} = ${g(l.pre)}` : '-'
          return [d.codes.line.get(l.line.id) ?? '', `${l.line.name}${l.line.wages ? ' (wages)' : ''}`, preCalc, l.weekly ? g(l.weekly) : '-', g(l.b.running), g(l.actual), g(l.remaining)]
        }),
        { right: [2, 3, 4, 5, 6], foot: [['', 'Sub-total', g(dt.pre), g(dt.weekly), g(dt.lines.reduce((a, l) => a + l.b.running, 0)), g(dt.actual), g(dt.remaining)]] },
      )
    }
    if (d.expenses.length) {
      heading('Spend')
      const byId = new Map(d.lines.map((l) => [l.id, l]))
      table(
        ['Date', 'Line', 'Supplier', 'Net', 'VAT', 'Gross'],
        d.expenses.map((e) => {
          const l = e.budget_line_id ? byId.get(e.budget_line_id) : undefined
          return [shortDate(e.spent_on), l ? `${l.department} › ${l.name}` : 'Unallocated', e.supplier ?? '', g(e.net_pence), g(e.vat_pence), g(e.gross_pence)]
        }),
        { right: [3, 4, 5] },
      )
    }
    const entered = d.performances.filter((p) => p.entered)
    if (entered.length) {
      heading('Box office to date')
      table(
        ['Date', 'Performance', 'Sold', 'Comps', 'Takings'],
        entered.map((p) => [shortDate(p.perf_date), p.kind === 'mat' ? 'Matinée' : 'Evening', `${p.sold}/${p.capacity ?? show.capacity}`, String(p.comps), g(p.gross_pence)]),
        { right: [2, 3, 4], foot: [['', 'Total', String(entered.reduce((a, p) => a + p.sold, 0)), '', g(entered.reduce((a, p) => a + p.gross_pence, 0))]] },
      )
    }
  }

  // ---------- footer ----------
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...MUTED)
    doc.text(`${show.title} · page ${i} of ${pages}`, M, doc.internal.pageSize.getHeight() - 20)
  }
  return doc.output('blob')
}
