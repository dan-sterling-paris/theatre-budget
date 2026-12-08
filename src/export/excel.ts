import ExcelJS from 'exceljs'
import { perfsPerWeek } from '../calc/income'
import { shortDate } from '../lib/dates'
import type { ExportData } from './data'

const GBP = '£#,##0.00;[Red]-£#,##0.00'
const GBP0 = '£#,##0;[Red]-£#,##0'
const PCT = '0.0"%"'
const BUDGET = 'Pre-Production & Running Budget'
const B = `'${BUDGET}'`
const p2 = (pence: number) => Math.round(pence) / 100

/** Absolute references to the Assumptions sheet. */
const A = {
  hol: 'Assumptions!$B$3', ni: 'Assumptions!$B$4', thr: 'Assumptions!$B$5', pen: 'Assumptions!$B$6', vatReg: 'Assumptions!$B$7',
  cont: 'Assumptions!$B$8', reh: 'Assumptions!$B$10', tech: 'Assumptions!$B$11', run: 'Assumptions!$B$12', running: 'Assumptions!$B$13',
  reserve: 'Assumptions!$B$14', cap: 'Assumptions!$B$16', ppw: 'Assumptions!$B$17', price: 'Assumptions!$B$18', sold: 'Assumptions!$B$19',
  tVat: 'Assumptions!$B$20', fee: 'Assumptions!$B$21', deal: 'Assumptions!$B$22', venue: 'Assumptions!$B$23', venueMin: 'Assumptions!$B$24',
  prodG: 'Assumptions!$B$25', gFee: 'Assumptions!$B$26', gPer: 'Assumptions!$B$27', coprod: 'Assumptions!$B$28',
  ttrOn: 'Assumptions!$B$30', ttrTour: 'Assumptions!$B$31', ttrRate: 'Assumptions!$B$32', ttrTRate: 'Assumptions!$B$33', ttrCap: 'Assumptions!$B$34', ttrRecoup: 'Assumptions!$B$35',
}

const f = (formula: string, result?: number) => ({ formula, result })
/** Round in whole pence exactly as the app does: ROUND(ROUND(x*100)·op)/100. */
const pr = (expr: string, op: string) => `ROUND(ROUND((${expr})*100,0)${op},0)/100`
const bold = { bold: true }
const head = (ws: ExcelJS.Worksheet, row: number, values: (string | null)[]) => {
  const r = ws.getRow(row)
  values.forEach((v, i) => { if (v !== null) r.getCell(i + 1).value = v })
  r.font = bold
  r.border = { bottom: { style: 'thin' } }
}

export async function buildWorkbook(d: ExportData): Promise<ExcelJS.Workbook> {
  const { show, settings, t, totals } = d
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Theatre Budget'
  wb.created = new Date()
  // The file carries formulas without cached results: have Excel/Numbers/Sheets calculate on open.
  wb.calcProperties = { fullCalcOnLoad: true }

  const top = wb.addWorksheet('Top Sheet', { views: [{ showGridLines: false }] })
  const budget = wb.addWorksheet(BUDGET, { views: [{ state: 'frozen', ySplit: 7, xSplit: 4 }] })
  const recoup = wb.addWorksheet('Recoupment Schedule', { views: [{ showGridLines: false }] })
  const box = wb.addWorksheet('Box Office', { views: [{ state: 'frozen', ySplit: 1 }] })
  const spend = wb.addWorksheet('Spend', { views: [{ state: 'frozen', ySplit: 1 }] })
  const income = wb.addWorksheet('Income')
  const as = wb.addWorksheet('Assumptions')

  // ---------- Assumptions ----------
  as.columns = [{ width: 34 }, { width: 16 }, { width: 50 }]
  as.getCell('A1').value = 'ASSUMPTIONS'
  as.getCell('A1').font = { bold: true, size: 14 }
  const assumption = (row: number, label: string, value: ExcelJS.CellValue, fmt?: string, note?: string) => {
    as.getCell(`A${row}`).value = label
    const c = as.getCell(`B${row}`)
    c.value = value
    if (fmt) c.numFmt = fmt
    if (note) as.getCell(`C${row}`).value = note
  }
  assumption(2, 'On-costs (wages lines)', null)
  as.getCell('A2').font = bold
  assumption(3, 'Holiday pay %', settings.holiday_pct, PCT)
  assumption(4, "Employer's NI %", settings.employer_ni_pct, PCT)
  assumption(5, 'NI weekly threshold £', p2(settings.ni_weekly_threshold_pence), GBP)
  assumption(6, 'Pension %', settings.pension_pct, PCT)
  assumption(7, 'VAT registered (1 = yes)', show.vat_registered ? 1 : 0, undefined, 'Registered: budget ex VAT. Not registered: VAT added to each line.')
  assumption(8, 'Contingency % (on pre-production)', show.contingency_pct, PCT)
  assumption(9, 'Timeline', null)
  as.getCell('A9').font = bold
  assumption(10, 'Rehearsal weeks (pre-production)', t.rehearsalWeeks, undefined, t.start ? `From ${shortDate(t.start)}` : undefined)
  assumption(11, 'Tech & preview weeks', t.techWeeks, undefined, t.firstPerf ? `First performance ${shortDate(t.firstPerf)}` : undefined)
  assumption(12, 'Run weeks', t.runWeeks, undefined, t.closing ? `Closes ${shortDate(t.closing)}` : undefined)
  assumption(13, 'Running weeks', f(`${A.tech}+${A.run}`, t.runningWeeks), undefined, 'Weeks at weekly running costs')
  assumption(14, 'Running reserve in capitalisation (weeks)', Number(show.reserve_weeks))
  assumption(15, 'Box office', null)
  as.getCell('A15').font = bold
  assumption(16, 'Seats per performance', show.capacity)
  assumption(17, 'Performances per week', perfsPerWeek(show.perf_pattern))
  assumption(18, 'Average ticket £ (inc VAT)', p2(show.avg_ticket_pence), GBP)
  assumption(19, 'Projected % sold', show.sold_pct, PCT)
  assumption(20, 'Tickets carry VAT (1 = yes)', show.ticket_vat ? 1 : 0)
  assumption(21, 'Box office charges % of NBOR', show.booking_fee_pct, PCT)
  assumption(22, 'Venue deal', show.deal_type, undefined, 'split / hire / guarantee')
  assumption(23, "Venue's share % of NBOR (split)", show.venue_pct, PCT)
  assumption(24, 'Venue weekly minimum £ (split)', p2(show.venue_min_pence), GBP)
  assumption(25, 'Guaranteed to producer £/wk (split)', p2(show.producer_guarantee_pence), GBP)
  assumption(26, 'Guarantee fee £ (guarantee)', p2(show.guarantee_fee_pence), GBP)
  assumption(27, 'Guarantee per', show.guarantee_per, undefined, 'week / run')
  assumption(28, 'Your co-production share %', show.coprod_share_pct, PCT)
  assumption(29, 'Theatre Tax Relief', null)
  as.getCell('A29').font = bold
  assumption(30, 'Claim TTR (1 = yes)', show.ttr_enabled ? 1 : 0)
  assumption(31, 'Touring production (1 = yes)', show.ttr_touring ? 1 : 0)
  assumption(32, 'Rate, non-touring %', settings.ttr_rate_pct, PCT)
  assumption(33, 'Rate, touring %', settings.ttr_touring_rate_pct, PCT)
  assumption(34, 'Cap: UK core as % of total core', settings.ttr_cap_pct, PCT)
  assumption(35, 'TTR reduces the amount to recoup (1 = yes)', show.ttr_in_recoup ? 1 : 0, undefined, 'Estimate: assumes the loss is surrendered for a payable credit')

  // ---------- Pre-Production & Running Budget ----------
  // Each block shows its working: Pay (No × Rate × X) + Holiday + NI + Pension + VAT = TOTAL.
  budget.columns = [
    { width: 7 }, { width: 10 }, { width: 22 }, { width: 34 }, { width: 7 }, { width: 5 }, { width: 5 }, { width: 5 }, { width: 6 },
    { width: 6 }, { width: 11 }, { width: 6 }, { width: 12 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 13 },
    { width: 6 }, { width: 11 }, { width: 6 }, { width: 12 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 13 },
    { width: 13 }, { width: 14 }, { width: 13 }, { width: 13 }, { width: 6 }, { width: 7 }, { width: 12, hidden: true }, { width: 12, hidden: true }, { width: 30 },
  ]
  budget.getCell('A1').value = 'PRE-PRODUCTION AND RUNNING BUDGET'
  budget.getCell('A1').font = { bold: true, size: 14 }
  budget.getCell('A3').value = 'PRODUCTION:'
  budget.getCell('D3').value = show.title
  budget.getCell('A4').value = 'VENUE:'
  budget.getCell('D4').value = show.venue ?? 'TBC'
  budget.getCell('A5').value = "SUBJECT TO CHANGE · Wages lines add holiday pay, employer's NI and pension (rates on Assumptions). Each part is shown and adds up to the TOTAL."
  budget.getCell('J6').value = 'PRE-PRODUCTION'
  budget.getCell('S6').value = 'RUNNING (WEEKLY)'
  budget.getCell('AB6').value = 'WHOLE RUN'
  budget.getRow(6).font = bold
  head(budget, 7, [
    'Line', 'Account', 'Department', 'Detail', 'Wages', 'Hol', 'NI', 'Pen', 'VAT %',
    'No', 'Rate', 'X', 'Pay', 'Holiday', 'Emp. NI', 'Pension', 'VAT', 'TOTAL',
    'No', 'Rate', 'X', 'Pay', 'Holiday', 'Emp. NI', 'Pension', 'VAT', 'TOTAL / wk',
    'Over run', 'Line total', 'Actual', 'Remaining', 'TTR', 'UK %', 'TTR core', 'UK core', 'Notes',
  ])

  /** Pay, holiday, NI, pension, VAT and total for one block, rounding exactly as the app does. */
  const block = (r: number, c: { qty: string; rate: string; x: string; pay: string; hol: string; ni: string; pen: string; vat: string; total: string }) => {
    const R = `$${c.rate}${r}`
    const Q = `$${c.qty}${r}`
    const X = `$${c.x}${r}`
    const holW = `${pr(R, `*${A.hol}/100`)}*$F${r}`
    const niW = `$G${r}*${pr(`MAX(0,${R}+${holW}-${A.thr})`, `*${A.ni}/100`)}`
    const penW = `${pr(R, `*${A.pen}/100`)}*$H${r}`
    const onCost = (weekly: string) => `IF(AND($E${r}=1,${R}>0),ROUND(${Q}*${X}*ROUND((${weekly})*100,0),0)/100,0)`
    const row = budget.getRow(r)
    row.getCell(c.pay).value = f(`ROUND(${Q}*ROUND(${R}*100,0)*${X},0)/100`)
    row.getCell(c.hol).value = f(onCost(holW))
    row.getCell(c.ni).value = f(onCost(niW))
    row.getCell(c.pen).value = f(onCost(penW))
    row.getCell(c.vat).value = f(`IF(${A.vatReg}=1,0,${pr(`$${c.pay}${r}+$${c.hol}${r}+$${c.ni}${r}+$${c.pen}${r}`, `*$I${r}/100`)})`)
    row.getCell(c.total).value = f(`SUM($${c.pay}${r}:$${c.vat}${r})`)
  }

  let r = 8
  const subtotalRows: number[] = []
  const lineRows = new Map<string, number>()
  const depts = [...new Set(d.lines.map((l) => l.department))]
  const SUM_COLS = ['M', 'N', 'O', 'P', 'Q', 'R', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE']
  for (const dept of depts) {
    const start = r
    for (const l of d.lines.filter((x) => x.department === dept)) {
      const row = budget.getRow(r)
      lineRows.set(l.id, r)
      const deptCode = d.codes.dept.get(dept)!
      row.values = [
        Number(deptCode), d.codes.line.get(l.id)!, dept, l.name, l.wages ? 1 : 0, l.holiday ? 1 : 0, l.employer_ni ? 1 : 0, l.pension ? 1 : 0, l.vat_rate,
        l.pre_qty, p2(l.pre_rate_pence), null,
      ]
      // A blank pre-production X follows the rehearsal weeks.
      row.getCell('L').value = l.pre_x !== null ? l.pre_x : f(A.reh, t.rehearsalWeeks)
      block(r, { qty: 'J', rate: 'K', x: 'L', pay: 'M', hol: 'N', ni: 'O', pen: 'P', vat: 'Q', total: 'R' })
      row.getCell('S').value = l.run_qty
      row.getCell('T').value = p2(l.run_rate_pence)
      row.getCell('U').value = l.run_x
      block(r, { qty: 'S', rate: 'T', x: 'U', pay: 'V', hol: 'W', ni: 'X', pen: 'Y', vat: 'Z', total: 'AA' })
      // Each weekly part × running weeks, so the over-run figure adds up too.
      row.getCell('AB').value = f(['V', 'W', 'X', 'Y', 'Z'].map((c) => pr(`$${c}${r}`, `*${A.running}`)).join('+'))
      row.getCell('AC').value = f(`$R${r}+$AB${r}`)
      row.getCell('AD').value = f(`SUMIF(Spend!$B:$B,$B${r},Spend!$H:$H)`)
      row.getCell('AE').value = f(`$AC${r}-$AD${r}`)
      // Theatre Tax Relief: only pre-production counts as core expenditure.
      row.getCell('AF').value = l.ttr ? 1 : 0
      row.getCell('AG').value = Number(l.ttr_uk_pct)
      row.getCell('AH').value = f(`$R${r}*$AF${r}`)
      row.getCell('AI').value = f(pr(`$AH${r}`, `*$AG${r}/100`))
      row.getCell('AJ').value = l.notes ?? ''
      r++
    }
    const end = r - 1
    const sub = budget.getRow(r)
    sub.getCell(4).value = `SUB-TOTAL ${dept.toUpperCase()}`
    for (const col of SUM_COLS) sub.getCell(col).value = f(`SUM(${col}${start}:${col}${end})`)
    sub.font = bold
    sub.border = { top: { style: 'thin' } }
    subtotalRows.push(r)
    r += 2
  }
  const totalRow = r
  budget.getCell(`D${totalRow}`).value = 'TOTAL'
  for (const col of SUM_COLS) budget.getCell(`${col}${totalRow}`).value = f(subtotalRows.length ? subtotalRows.map((x) => `${col}${x}`).join('+') : '0')
  budget.getRow(totalRow).font = bold
  budget.getRow(totalRow).border = { top: { style: 'double' } }
  for (let i = 8; i <= totalRow; i++) for (const col of ['K', 'T', ...SUM_COLS]) budget.getCell(`${col}${i}`).numFmt = GBP
  // A hairline before each block: pre-production | running | whole run.
  for (let i = 6; i <= totalRow; i++) {
    for (const col of ['J', 'S', 'AB']) {
      const c = budget.getCell(`${col}${i}`)
      c.border = { ...c.border, left: { style: 'thin', color: { argb: 'FFBFBFBF' } } }
    }
  }

  // ---------- Spend ----------
  spend.columns = [{ width: 12 }, { width: 11 }, { width: 38 }, { width: 22 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 13 }, { width: 11 }]
  head(spend, 1, ['Date', 'Account', 'Line', 'Supplier', 'Net', 'VAT', 'Gross', 'Counts as', 'Status'])
  const lineById = new Map(d.lines.map((l) => [l.id, l]))
  d.expenses.forEach((e, i) => {
    const row = spend.getRow(i + 2)
    const l = e.budget_line_id ? lineById.get(e.budget_line_id) : undefined
    row.values = [e.spent_on, l ? d.codes.line.get(l.id)! : '', l ? `${l.department} › ${l.name}` : 'Unallocated', e.supplier ?? '', p2(e.net_pence), p2(e.vat_pence), p2(e.gross_pence), null, e.status]
    row.getCell(8).value = f(`IF(${A.vatReg}=1,E${i + 2},G${i + 2})`)
    for (const c of [5, 6, 7, 8]) row.getCell(c).numFmt = GBP
  })

  // ---------- Top Sheet ----------
  top.columns = [{ width: 3 }, { width: 9 }, { width: 34 }, { width: 16 }, { width: 16 }]
  top.getCell('B1').value = `${show.title.toUpperCase()} BUDGET SUMMARY`
  top.getCell('B1').font = { bold: true, size: 14 }
  top.getCell('B2').value = [show.venue, t.start && `${shortDate(t.start)} – ${shortDate(t.closing)}`, `Generated ${d.generated}`].filter(Boolean).join(' · ')
  top.getCell('B3').value = 'SUBJECT TO CHANGE'
  let tr = 5
  top.getCell(`B${tr}`).value = 'PRE-PRODUCTION BUDGET'
  top.getCell(`B${tr}`).font = bold
  tr++
  const preStart = tr
  for (const dept of depts) {
    const code = d.codes.dept.get(dept)!
    top.getCell(`B${tr}`).value = Number(code)
    top.getCell(`C${tr}`).value = dept.toUpperCase()
    top.getCell(`D${tr}`).value = f(`SUMIF(${B}!$A:$A,$B${tr},${B}!$R:$R)`)
    tr++
  }
  const preSub = tr
  top.getCell(`C${preSub}`).value = 'SUB-TOTAL'
  top.getCell(`D${preSub}`).value = f(depts.length ? `SUM(D${preStart}:D${preSub - 1})` : '0')
  top.getCell(`C${preSub + 1}`).value = 'CONTINGENCY'
  top.getCell(`D${preSub + 1}`).value = f(pr(`D${preSub}`, `*${A.cont}/100`))
  const preTot = preSub + 2
  top.getCell(`C${preTot}`).value = 'PRE-PRODUCTION TOTAL'
  top.getCell(`D${preTot}`).value = f(`D${preSub}+D${preSub + 1}`)
  top.getRow(preTot).font = bold
  tr = preTot + 2
  top.getCell(`B${tr}`).value = 'RUNNING BUDGET'
  top.getCell(`B${tr}`).font = bold
  top.getCell(`D${tr}`).value = 'Weekly'
  top.getCell(`E${tr}`).value = 'Over the run'
  top.getRow(tr).font = bold
  tr++
  const runStart = tr
  for (const dept of depts) {
    top.getCell(`B${tr}`).value = Number(d.codes.dept.get(dept)!)
    top.getCell(`C${tr}`).value = dept.toUpperCase()
    top.getCell(`D${tr}`).value = f(`SUMIF(${B}!$A:$A,$B${tr},${B}!$AA:$AA)`)
    top.getCell(`E${tr}`).value = f(`SUMIF(${B}!$A:$A,$B${tr},${B}!$AB:$AB)`)
    tr++
  }
  const runTot = tr
  top.getCell(`C${runTot}`).value = 'TOTAL'
  top.getCell(`D${runTot}`).value = f(depts.length ? `SUM(D${runStart}:D${runTot - 1})` : '0')
  top.getCell(`E${runTot}`).value = f(depts.length ? `SUM(E${runStart}:E${runTot - 1})` : '0')
  top.getRow(runTot).font = bold
  const capRow = runTot + 2
  top.getCell(`C${capRow}`).value = 'CAPITALISATION'
  top.getCell(`D${capRow}`).value = f(`D${preTot}+${pr(`D${runTot}`, `*${A.reserve}`)}`)
  top.getCell(`C${capRow + 1}`).value = f(`"(includes "&${A.reserve}&" weeks running costs)"`)
  top.getCell(`C${capRow + 2}`).value = 'WHOLE RUN'
  top.getCell(`D${capRow + 2}`).value = f(`D${preTot}+E${runTot}`)
  top.getCell(`C${capRow + 3}`).value = f(`"(pre-production + "&${A.running}&" running weeks)"`)
  const T0 = capRow + 5
  top.getCell(`B${T0}`).value = 'THEATRE TAX RELIEF (ESTIMATE)'
  top.getCell(`B${T0}`).font = bold
  const ttrRows: [string, string, string?][] = [
    ['Core expenditure (qualifying pre-production)', `SUM(${B}!$AH:$AH)`],
    ['UK core expenditure', `SUM(${B}!$AI:$AI)`],
    ['Cap (share of core that can qualify)', pr(`D${T0 + 1}`, `*${A.ttrCap}/100`)],
    ['Qualifying expenditure', `MIN(D${T0 + 2},D${T0 + 3})`],
    ['Rate', `IF(${A.ttrTour}=1,${A.ttrTRate},${A.ttrRate})`, PCT],
    ['Estimated TTR credit', `IF(${A.ttrOn}=1,${pr(`D${T0 + 4}`, `*D${T0 + 5}/100`)},0)`],
    ['Capitalisation after TTR', `D${capRow}-D${T0 + 6}`],
  ]
  ttrRows.forEach(([label, formula, fmt], i) => {
    top.getCell(`C${T0 + 1 + i}`).value = label
    top.getCell(`D${T0 + 1 + i}`).value = f(formula)
    top.getCell(`D${T0 + 1 + i}`).numFmt = fmt ?? GBP0
  })
  top.getRow(T0 + 6).font = bold
  const ttrCreditRow = T0 + 6
  top.getRow(capRow).font = { bold: true, size: 12 }
  top.getRow(capRow + 2).font = bold
  for (let i = 5; i <= capRow + 2; i++) for (const c of ['D', 'E']) top.getCell(`${c}${i}`).numFmt = GBP0

  // ---------- Income (other income + royalties) ----------
  income.columns = [{ width: 34 }, { width: 14 }, { width: 12 }]
  head(income, 1, ['Other income', 'Amount', 'Received'])
  d.incomeLines.forEach((l, i) => {
    income.getRow(i + 2).values = [l.name, p2(l.amount_pence), l.received ? 'Yes' : 'Expected']
    income.getCell(`B${i + 2}`).numFmt = GBP
  })
  const incTotal = d.incomeLines.length + 2
  income.getCell(`A${incTotal}`).value = 'TOTAL'
  income.getCell(`B${incTotal}`).value = f(d.incomeLines.length ? `SUM(B2:B${incTotal - 1})` : '0')
  income.getCell(`B${incTotal}`).numFmt = GBP
  income.getRow(incTotal).font = bold
  const royStart = incTotal + 2
  head(income, royStart, ['Royalties', '% of box office', 'Base'])
  d.royalties.forEach((ry, i) => { income.getRow(royStart + 1 + i).values = [ry.name, ry.pct, ry.base.toUpperCase()] })

  // ---------- Recoupment Schedule ----------
  recoup.columns = [{ width: 32 }, ...Array.from({ length: 10 }, () => ({ width: 12 }))]
  recoup.getCell('A1').value = 'RECOUPMENT SCHEDULE'
  recoup.getCell('A1').font = { bold: true, size: 14 }
  recoup.getCell('A2').value = 'SUBJECT TO CHANGE · full weeks at the performance pattern'
  recoup.getCell('A4').value = 'Pre-production total (incl. contingency)'
  recoup.getCell('B4').value = f(`'Top Sheet'!D${preTot}`)
  recoup.getCell('A5').value = 'Less other income and TTR'
  recoup.getCell('B5').value = f(`Income!B${incTotal}+IF(${A.ttrRecoup}=1,'Top Sheet'!D${ttrCreditRow},0)`)
  recoup.getCell('A6').value = 'To recoup'
  recoup.getCell('B6').value = f('B4-B5')
  recoup.getCell('A7').value = 'Weekly running costs'
  recoup.getCell('B7').value = f(`'Top Sheet'!D${runTot}`)
  recoup.getCell('A8').value = 'Running weeks'
  recoup.getCell('B8').value = f(A.running)
  for (const c of ['B4', 'B5', 'B6', 'B7']) recoup.getCell(c).numFmt = GBP0
  recoup.getRow(6).font = bold

  const R0 = 10
  const cols = 'BCDEFGHIJK'.split('')
  const pcts = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10]
  const label = (row: number, text: string, b = false) => {
    recoup.getCell(`A${row}`).value = text
    if (b) recoup.getRow(row).font = bold
  }
  label(R0, 'Box office %', true)
  label(R0 + 1, 'Gross box office £')
  label(R0 + 2, 'Net box office (NBOR) £')
  label(R0 + 3, 'Box office charges')
  label(R0 + 4, 'Venue share / rent')
  label(R0 + 5, "Producer's share", true)
  const royRow0 = R0 + 6
  d.royalties.forEach((ry, i) => label(royRow0 + i, `Royalty: ${ry.name} (${ry.pct}% ${ry.base.toUpperCase()})`))
  const royTotRow = royRow0 + d.royalties.length
  label(royTotRow, 'Total royalties')
  label(royTotRow + 1, 'Weekly running costs')
  label(royTotRow + 2, 'Total weekly profit/loss £', true)
  label(royTotRow + 3, 'Weeks to recoupment')
  label(royTotRow + 4, 'Profit/loss over the run', true)
  const gWeekly = `IF(${A.gPer}="week",${A.gFee},${pr(A.gFee, `/MAX(${A.running},1)`)})`
  pcts.forEach((pct, i) => {
    const c = cols[i]
    const cell = (row: number) => `${c}${row}`
    recoup.getCell(cell(R0)).value = pct
    recoup.getCell(cell(R0)).numFmt = '0"%"'
    recoup.getCell(cell(R0 + 1)).value = f(`ROUND(${A.cap}*ROUND(${A.price}*100,0)*${c}${R0}/100,0)/100*${A.ppw}`)
    recoup.getCell(cell(R0 + 2)).value = f(`IF(${A.tVat}=1,${pr(`${c}${R0 + 1}`, '/1.2')},${c}${R0 + 1})`)
    recoup.getCell(cell(R0 + 3)).value = f(pr(`${c}${R0 + 2}`, `*${A.fee}/100`))
    recoup.getCell(cell(R0 + 4)).value = f(`IF(${A.deal}="split",MAX(${pr(`${c}${R0 + 2}`, `*${A.venue}/100`)},${A.venueMin}),IF(${A.deal}="guarantee",${c}${R0 + 2}-${c}${R0 + 3}-${gWeekly},0))`)
    recoup.getCell(cell(R0 + 5)).value = f(`IF(${A.deal}="split",MAX(${c}${R0 + 2}-${c}${R0 + 4}-${c}${R0 + 3},${A.prodG}),IF(${A.deal}="hire",${c}${R0 + 2}-${c}${R0 + 3},${gWeekly}))`)
    d.royalties.forEach((ry, j) => {
      recoup.getCell(cell(royRow0 + j)).value = f(pr(ry.base === 'gbor' ? `${c}${R0 + 1}` : `${c}${R0 + 2}`, `*Income!$B$${royStart + 1 + j}/100`))
    })
    recoup.getCell(cell(royTotRow)).value = f(d.royalties.length ? `SUM(${c}${royRow0}:${c}${royTotRow - 1})` : '0')
    recoup.getCell(cell(royTotRow + 1)).value = f('$B$7')
    recoup.getCell(cell(royTotRow + 2)).value = f(`${c}${R0 + 5}-${c}${royTotRow}-${c}${royTotRow + 1}`)
    recoup.getCell(cell(royTotRow + 3)).value = f(`IF($B$6<=0,0,IF(${c}${royTotRow + 2}>0,ROUNDUP($B$6/${c}${royTotRow + 2}*4,0)/4,"—"))`)
    recoup.getCell(cell(royTotRow + 4)).value = f(`${pr(`${c}${royTotRow + 2}`, '*$B$8')}-$B$6`)
    for (let row = R0 + 1; row <= royTotRow + 4; row++) if (row !== royTotRow + 3) recoup.getCell(cell(row)).numFmt = GBP0
  })
  const beRow = royTotRow + 6
  recoup.getCell(`A${beRow}`).value = 'Weekly break-even % sold'
  recoup.getCell(`B${beRow}`).value = d.breakEven?.weeklyPct ?? 'not reachable'
  recoup.getCell(`A${beRow + 1}`).value = '% sold to recoup within the run'
  recoup.getCell(`B${beRow + 1}`).value = d.breakEven?.recoupPct ?? 'not reachable'
  recoup.getCell(`C${beRow}`).value = 'Calculated by the app at export (dated performances, part weeks).'
  if (d.run) {
    recoup.getCell(`A${beRow + 3}`).value = `Run forecast at ${show.sold_pct}% (entered box office + projection)`
    recoup.getCell(`A${beRow + 3}`).font = bold
    const lines: [string, number][] = [
      ['Gross box office', d.run.gross], ["Producer's share", d.run.producerTotal], ['Royalties', -d.run.royaltiesTotal],
      ['Running costs', -d.run.runningTotal], ['To recoup', -d.run.recoupable], ['Net over the run', d.run.net],
      [`Your share (${show.coprod_share_pct}%)`, d.run.yourShare],
    ]
    lines.forEach(([k, v], i) => {
      recoup.getCell(`A${beRow + 4 + i}`).value = k
      recoup.getCell(`B${beRow + 4 + i}`).value = p2(v)
      recoup.getCell(`B${beRow + 4 + i}`).numFmt = GBP0
    })
  }

  // ---------- Box Office ----------
  box.columns = [{ width: 12 }, { width: 10 }, { width: 10 }, { width: 8 }, { width: 8 }, { width: 13 }, { width: 9 }, { width: 13 }, { width: 13 }]
  head(box, 1, ['Date', 'Perf', 'Capacity', 'Sold', 'Comps', 'Takings', 'Entered', 'Projected', 'Forecast'])
  d.performances.forEach((p, i) => {
    const row = box.getRow(i + 2)
    const rr = i + 2
    row.values = [p.perf_date, p.kind === 'mat' ? 'Matinée' : 'Evening', null, p.entered ? p.sold : null, p.entered ? p.comps : null, p.entered ? p2(p.gross_pence) : null, p.entered ? 'Y' : 'N']
    row.getCell(3).value = p.capacity ?? f(A.cap, show.capacity)
    row.getCell(8).value = f(`ROUND(C${rr}*ROUND(${A.price}*100,0)*${A.sold}/100,0)/100`)
    row.getCell(9).value = f(`IF(G${rr}="Y",F${rr},H${rr})`)
    for (const c of [6, 8, 9]) row.getCell(c).numFmt = GBP
  })
  if (d.performances.length) {
    const tot = d.performances.length + 2
    box.getCell(`A${tot}`).value = 'TOTAL'
    for (const c of ['D', 'E', 'F', 'H', 'I']) box.getCell(`${c}${tot}`).value = f(`SUM(${c}2:${c}${tot - 1})`)
    for (const c of ['F', 'H', 'I']) box.getCell(`${c}${tot}`).numFmt = GBP
    box.getRow(tot).font = bold
  }

  // Keep a reference for tests and tools.
  ;(wb as ExcelJS.Workbook & { _refs?: unknown })._refs = { preTot, runTot, capRow, totalRow, lineRows, R0, royTotRow, incTotal, ttrCreditRow }
  void totals
  return wb
}

export interface WorkbookRefs {
  preTot: number; runTot: number; capRow: number; totalRow: number; lineRows: Map<string, number>; R0: number; royTotRow: number; incTotal: number; ttrCreditRow: number
}
export const refsOf = (wb: ExcelJS.Workbook) => (wb as ExcelJS.Workbook & { _refs: WorkbookRefs })._refs
