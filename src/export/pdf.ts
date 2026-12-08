import { jsPDF } from 'jspdf'
import autoTable, { type RowInput } from 'jspdf-autotable'
import { shortDate } from '../lib/dates'
import { formatGBP } from '../lib/money'
import type { ExportData } from './data'
import { detailRows, money, qtyText } from './detailRows'

const ACCENT: [number, number, number] = [79, 70, 229]
const MUTED: [number, number, number] = [113, 113, 122]
const g = (p: number) => formatGBP(p, true)

/** Budget summary (and optionally full detail) as a PDF for investors, funders and boards. */
export function buildPdf(d: ExportData, full: boolean): Blob {
  const { show, t, totals, run, breakEven, ttr } = d
  // The detailed version needs the width: landscape. The summary stays portrait.
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: full ? 'landscape' : 'portrait' })
  const W = doc.internal.pageSize.getWidth()
  const M = 40
  let y = M

  const lastY = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const H = doc.internal.pageSize.getHeight()
  const heading = (text: string) => {
    if (y > H - 100) { doc.addPage(); y = M }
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
      // One line per row: long text is cut with an ellipsis rather than wrapping into taller rows.
      styles: { fontSize: 9, cellPadding: { top: 3.5, bottom: 3.5, left: 4, right: 4 }, textColor: 30, overflow: 'ellipsize' },
      alternateRowStyles: { fillColor: [248, 248, 250] },
      headStyles: { fontStyle: 'bold', textColor: MUTED, lineWidth: { bottom: 0.5 }, lineColor: 200, overflow: 'linebreak' },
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
  if (ttr.enabled) {
    tiles.push(['Theatre Tax Relief (est.)', g(ttr.credit)])
    tiles.push(['Capitalisation after TTR', g(totals.capitalisation - ttr.credit)])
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

  // ---------- Theatre Tax Relief ----------
  if (ttr.enabled) {
    heading(`Theatre Tax Relief (estimate, ${show.ttr_touring ? 'touring' : 'non-touring'} rate ${ttr.rate}%)`)
    table(
      ['', 'Amount'],
      [
        ['Core expenditure (qualifying pre-production)', g(ttr.core)],
        ['UK core expenditure', g(ttr.ukCore)],
        [`Cap (${d.settings.ttr_cap_pct}% of core)`, g(ttr.cap)],
        ['Qualifying expenditure', g(ttr.qualifying)],
      ],
      {
        right: [1],
        foot: [
          [`Estimated credit (${ttr.rate}%)`, g(ttr.credit)],
          [show.ttr_in_recoup ? 'Reduces the amount to recoup' : 'Not counted towards recoupment', ''],
        ],
      },
    )
  }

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
    // One landscape table: Account | Department | Detail, then each block's working.
    // Line rows show Qty × Rate × X = Pay; part rows add holiday, NI, pension and VAT; the "=" row is the line total.
    const rate = (p: number | undefined) => (p ? formatGBP(p, p % 100 === 0) : '')
    const rows = detailRows(totals, d.codes, d.settings)
    const shade = (rgb: [number, number, number]) => ({ fillColor: rgb })
    const body: RowInput[] = rows.filter((r) => r.kind !== 'grand').map((r) => {
      const money6 = [money(r.pre), money(r.weekly), money(r.over), money(r.actual), money(r.remaining)]
      if (r.kind === 'part') {
        const st = { textColor: MUTED, fontSize: 7.5, fontStyle: 'italic' as const, ...shade([255, 255, 255]) }
        return [
          { content: '', styles: st }, { content: r.detail, colSpan: 2, styles: { ...st, cellPadding: { top: 2.5, bottom: 2.5, left: 14, right: 3 } } },
          // On-costs read like any line: Qty × (per person, per week) × X = Total.
          { content: qtyText(r.preQty), styles: st }, { content: r.preRate ? formatGBP(r.preRate) : r.pre ? r.rateNote ?? '' : '', styles: st }, { content: qtyText(r.preX), styles: st }, { content: money6[0], styles: st },
          { content: qtyText(r.runQty), styles: st }, { content: r.runRate ? formatGBP(r.runRate) : r.weekly ? r.rateNote ?? '' : '', styles: st }, { content: qtyText(r.runX), styles: st }, { content: money6[1], styles: st },
          { content: money6[2], styles: st }, { content: '', colSpan: 3, styles: st },
        ]
      }
      if (r.kind === 'total') {
        const st = { fontStyle: 'bold' as const, ...shade([255, 255, 255]) }
        return [
          { content: '', styles: st }, { content: r.detail, colSpan: 2, styles: { ...st, cellPadding: { top: 2.5, bottom: 3.5, left: 14, right: 3 } } },
          { content: '', colSpan: 3, styles: st }, { content: money6[0], styles: st },
          { content: '', colSpan: 3, styles: st }, { content: money6[1], styles: st },
          { content: money6[2], styles: st }, { content: money6[3], styles: st }, { content: money6[4], styles: st }, { content: '', styles: st },
        ]
      }
      if (r.kind === 'subtotal') {
        const st = { fontStyle: 'bold' as const, ...shade([238, 238, 240]) }
        return [
          { content: r.account ?? '', styles: st }, { content: r.detail, colSpan: 2, styles: st },
          { content: '', colSpan: 3, styles: st }, { content: money6[0], styles: st },
          { content: '', colSpan: 3, styles: st }, { content: money6[1], styles: st },
          { content: money6[2], styles: st }, { content: money6[3], styles: st }, { content: money6[4], styles: st }, { content: '', styles: st },
        ]
      }
      const st = shade([255, 255, 255])
      return [r.account ?? '', r.department ?? '', r.detail, qtyText(r.preQty), rate(r.preRate), qtyText(r.preX), money6[0], qtyText(r.runQty), rate(r.runRate), qtyText(r.runX), money6[1], money6[2], money6[3], money6[4], r.ttr ?? '']
        .map((content) => ({ content, styles: st }))
    })
    const grand = rows.find((r) => r.kind === 'grand')!
    const blank = (n: number) => ({ content: '', colSpan: n })
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M, bottom: 36 },
      theme: 'plain',
      head: [
        [blank(3), { content: 'PRE-PRODUCTION', colSpan: 4, styles: { halign: 'center' } }, { content: 'WEEKLY RUNNING', colSpan: 4, styles: { halign: 'center' } }, { content: 'WHOLE RUN', colSpan: 4, styles: { halign: 'center' } }],
        ['Account', 'Department', 'Detail', 'Qty', 'Rate', 'X', 'Total', 'Qty', 'Rate', 'X', 'Total / wk', `Over ${totals.runningWeeks} wks`, 'Actual', 'Remaining', 'TTR UK'],
      ],
      body,
      foot: [[
        '', { content: 'TOTAL', colSpan: 2 }, blank(3), money(grand.pre), blank(3), money(grand.weekly), money(grand.over), money(grand.actual), money(grand.remaining),
        ttr.enabled ? g(ttr.credit) : '',
      ]],
      // Fixed one-line rows: text that doesn't fit is cut with an ellipsis instead of wrapping.
      styles: { fontSize: 8, cellPadding: { top: 3.5, bottom: 3.5, left: 3, right: 3 }, textColor: 30, overflow: 'ellipsize', valign: 'middle' },
      headStyles: { fontStyle: 'bold', textColor: MUTED, fontSize: 7, lineWidth: { bottom: 0.5 }, lineColor: 200, overflow: 'linebreak' },
      footStyles: { fontStyle: 'bold', textColor: 20, lineWidth: { top: 0.75 }, lineColor: 80 },
      columnStyles: {
        0: { cellWidth: 42 }, 1: { cellWidth: 70, textColor: MUTED }, 2: { cellWidth: 'auto' },
        3: { cellWidth: 34, halign: 'right', cellPadding: { top: 3.5, bottom: 3.5, left: 13, right: 3 } }, 4: { cellWidth: 46, halign: 'right' }, 5: { cellWidth: 22, halign: 'right' }, 6: { cellWidth: 58, halign: 'right' },
        7: { cellWidth: 34, halign: 'right', cellPadding: { top: 3.5, bottom: 3.5, left: 13, right: 3 } }, 8: { cellWidth: 46, halign: 'right' }, 9: { cellWidth: 22, halign: 'right' }, 10: { cellWidth: 56, halign: 'right' },
        11: { cellWidth: 66, halign: 'right', cellPadding: { top: 3.5, bottom: 3.5, left: 13, right: 3 } }, 12: { cellWidth: 52, halign: 'right' }, 13: { cellWidth: 56, halign: 'right' }, 14: { cellWidth: 32, halign: 'right' },
      },
      didParseCell: (h) => {
        if (h.section !== 'body' && h.column.index >= 3 && h.row.index === (h.section === 'head' ? 1 : 0)) h.cell.styles.halign = 'right'
        if (h.section === 'body' && h.column.index >= 3) h.cell.styles.halign = 'right'
      },
      // A hairline before each block (pre-production | weekly running | whole run), and above each line's "=" total.
      didDrawCell: (h) => {
        if ([3, 7, 11].includes(h.column.index)) doc.setDrawColor(200).setLineWidth(0.5).line(h.cell.x, h.cell.y, h.cell.x, h.cell.y + h.cell.height)
        const raw = h.row.raw as { content?: string }[] | undefined
        const isTotal = h.section === 'body' && Array.isArray(raw) && typeof raw[1] === 'object' && String(raw[1]?.content ?? '').startsWith('= ')
        if (isTotal && [6, 10, 11].includes(h.column.index)) doc.setDrawColor(150).setLineWidth(0.4).line(h.cell.x + 4, h.cell.y, h.cell.x + h.cell.width - 2, h.cell.y)
      },
    })
    y = lastY() + 12
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...MUTED)
    doc.text(`Each line: Qty × Rate × X, then holiday pay, employer's NI (on weekly pay above ${formatGBP(d.settings.ni_weekly_threshold_pence, true)}), pension and VAT where they apply, per person per week; "=" is the line total. Pre-production excludes ${show.contingency_pct}% contingency (${g(totals.contingency)}). TTR UK: share counted as UK core expenditure (– = not core).`, M, y)
    y += 26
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
