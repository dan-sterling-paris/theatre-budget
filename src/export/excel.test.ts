import type ExcelJS from 'exceljs'
import { HyperFormula } from 'hyperformula'
import { describe, expect, it } from 'vitest'
import { line } from '../test/fixtures'
import { lineBreakdown } from '../calc/lineCost'
import { showTotals } from '../calc/totals'
import { ttrEstimate } from '../calc/ttr'
import { DEFAULT_PATTERN, DEFAULT_SETTINGS, type Expense, type Show } from '../lib/types'
import { exportData } from './data'
import { buildWorkbook, refsOf } from './excel'

function recalc(wb: ExcelJS.Workbook) {
  const sheets: Record<string, (string | number | boolean | null)[][]> = {}
  wb.eachSheet((ws) => {
    const rows: (string | number | boolean | null)[][] = []
    ws.eachRow({ includeEmpty: true }, (row, r) => {
      const out: (string | number | boolean | null)[] = []
      row.eachCell({ includeEmpty: true }, (cell, c) => {
        const v = cell.value as ExcelJS.CellValue
        out[c - 1] = v && typeof v === 'object' && 'formula' in v ? `=${v.formula}` : (v as string | number | null)
      })
      rows[r - 1] = out
    })
    sheets[ws.name] = Array.from(rows, (r) => Array.from(r ?? [], (c) => c ?? null))
  })
  const hf = HyperFormula.buildFromSheets(sheets, { licenseKey: 'gpl-v3' })
  return (sheet: string, addr: string) => {
    const m = addr.match(/^([A-Z]+)(\d+)$/)!
    const col = m[1].split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1
    return hf.getCellValue({ sheet: hf.getSheetId(sheet)!, row: Number(m[2]) - 1, col })
  }
}

const SHOW: Show = {
  id: 's', title: 'Test Show', scale: 'Fringe', venue: 'The Venue', vat_registered: false,
  rehearsal_start: '2027-01-04', rehearsal_weeks: 3.5, tech_weeks: 1, run_weeks: 4.5, first_perf: null, first_preview: null, closing: null, timeline_anchor: 'start',
  contingency_pct: 7.5, reserve_weeks: 2, status: 'active', current_version_id: 'v', company_text: '',
  capacity: 120, avg_ticket_pence: 2250, sold_pct: 65, ticket_vat: true, booking_fee_pct: 7, perf_pattern: DEFAULT_PATTERN,
  deal_type: 'split', venue_pct: 30, venue_min_pence: 60000, producer_guarantee_pence: 0, guarantee_fee_pence: 0, guarantee_per: 'week',
  coprod_share_pct: 50, ttr_enabled: true, ttr_touring: false, ttr_in_recoup: true, created_at: '',
}
const S = { ...DEFAULT_SETTINGS }
const LINES = [
  line({ id: 'dir', department: 'Fees', name: 'Director', pre_rate_pence: 150000, pre_x: 1, vat_rate: 0 }),
  line({ id: 'des', department: 'Fees', name: 'Designer', pre_rate_pence: 99999, pre_x: 1, vat_rate: 20, ttr_uk_pct: 37.5 }),
  line({ id: 'cast', department: 'Salaries', name: 'Cast / Principals', wages: true, pre_x: null, pre_qty: 2, pre_rate_pence: 61733, run_qty: 2, run_rate_pence: 60117, vat_rate: 0 }),
  line({ id: 'sm', department: 'Salaries', name: 'Stage Manager', wages: true, holiday: false, pre_rate_pence: 9000, pre_x: 2.5, run_rate_pence: 54511, vat_rate: 0 }),
  line({ id: 'lx', department: 'Physical Production', name: 'Lighting Hires', run_rate_pence: 452837, run_x: 0.2 }),
  line({ id: 'pr', department: 'Press & Marketing', name: 'PR Fees', ttr: false, pre_qty: 1.2, pre_rate_pence: 150000, pre_x: 1, run_rate_pence: 33333 }),
  line({ id: 'off', department: 'Fees', name: 'Skipped', decision: 'skip', pre_rate_pence: 777 }),
]
const EXP: Expense[] = [
  { id: 'e1', show_id: 's', budget_line_id: 'des', spent_on: '2027-01-10', supplier: 'X', net_pence: 50000, vat_pence: 10000, gross_pence: 60000, status: 'paid', note: null, created_at: '' },
  { id: 'e2', show_id: 's', budget_line_id: null, spent_on: '2027-01-11', supplier: null, net_pence: 1000, vat_pence: 0, gross_pence: 1000, status: 'paid', note: null, created_at: '' },
]
const ROY = [
  { id: 'r1', show_id: 's', name: 'Author', pct: 8, base: 'nbor' as const, sort_order: 0 },
  { id: 'r2', show_id: 's', name: 'Director', pct: 1.5, base: 'gbor' as const, sort_order: 1 },
]
const INC = [{ id: 'i1', show_id: 's', name: 'Arts Council', amount_pence: 150000, received: false, sort_order: 0 }]

function data(show: Show) {
  const totals = showTotals(LINES, EXP, S, show)
  const ttr = ttrEstimate(LINES, S, show)
  const runInputs = { show, royalties: ROY, otherIncome: INC, preTotal: totals.preTotal, weeklyRunning: totals.weekly, performances: [], ttrCredit: ttr.towardsRecoup }
  return { d: exportData({ show, settings: S, lines: LINES, totals, ttr, expenses: EXP, performances: [], royalties: ROY, incomeLines: INC, runInputs }), totals, ttr }
}

describe('excel export', () => {
  const cases: [string, Show][] = [
    ['not VAT registered, split deal', SHOW],
    ['VAT registered, hire', { ...SHOW, vat_registered: true, deal_type: 'hire' }],
    ['guarantee per run', { ...SHOW, deal_type: 'guarantee', guarantee_fee_pence: 2500000, guarantee_per: 'run' }],
    ['touring TTR, not in recoupment', { ...SHOW, ttr_touring: true, ttr_in_recoup: false }],
    ['TTR off', { ...SHOW, ttr_enabled: false }],
  ]
  for (const [name, show] of cases) {
    it(`formulas recalculate to the app's numbers: ${name}`, async () => {
      const { d, totals, ttr } = data(show)
      const wb = await buildWorkbook(d)
      const get = recalc(wb)
      const refs = refsOf(wb)
      const pounds = (p: number) => Math.round(p) / 100
      const B = 'Pre-Production & Running Budget'

      for (const l of LINES.filter((x) => x.decision === 'include')) {
        const r = refs.lineRows.get(l.id)!
        const b = lineBreakdown(l, S, show)
        expect(get(B, `R${r}`), `${l.name} pre`).toBeCloseTo(pounds(b.pre.cost), 6)
        expect(get(B, `AA${r}`), `${l.name} weekly`).toBeCloseTo(pounds(b.week.cost), 6)
        expect(get(B, `AB${r}`), `${l.name} run`).toBeCloseTo(pounds(b.running), 6)
        // Every part shown matches the app, and the parts add up to the total.
        const parts = ['pay', 'holiday', 'ni', 'pension', 'vat'] as const
        parts.forEach((k, i) => {
          expect(get(B, `${'MNOPQ'[i]}${r}`), `${l.name} pre ${k}`).toBeCloseTo(pounds(b.pre.parts[k]), 6)
          expect(get(B, `${'VWXYZ'[i]}${r}`), `${l.name} weekly ${k}`).toBeCloseTo(pounds(b.week.parts[k]), 6)
        })
        const sum = (cols: string) => cols.split('').reduce((a, c) => a + Number(get(B, `${c}${r}`)), 0)
        expect(sum('MNOPQ')).toBeCloseTo(Number(get(B, `R${r}`)), 6)
        expect(sum('VWXYZ')).toBeCloseTo(Number(get(B, `AA${r}`)), 6)
      }
      expect(get('Top Sheet', `D${refs.preTot}`)).toBeCloseTo(pounds(totals.preTotal), 6)
      expect(get('Top Sheet', `D${refs.runTot}`)).toBeCloseTo(pounds(totals.weekly), 6)
      expect(get('Top Sheet', `D${refs.capRow}`)).toBeCloseTo(pounds(totals.capitalisation), 6)
      expect(get('Top Sheet', `D${refs.capRow + 2}`)).toBeCloseTo(pounds(totals.total), 6)
      expect(get(B, `AD${refs.totalRow}`)).toBeCloseTo(pounds(totals.actual - totals.unallocated), 6)
      expect(get('Top Sheet', `D${refs.ttrCreditRow}`), 'TTR credit').toBeCloseTo(pounds(ttr.credit), 6)
      expect(get('Recoupment Schedule', 'B6'), 'to recoup').toBeCloseTo(pounds(d.run!.recoupable), 6)

      d.schedule.forEach((row, i) => {
        const c = 'BCDEFGHIJK'[i]
        expect(get('Recoupment Schedule', `${c}${refs.R0 + 2}`), `NBOR ${row.pct}%`).toBeCloseTo(pounds(row.nbor), 6)
        expect(get('Recoupment Schedule', `${c}${refs.R0 + 5}`), `producer ${row.pct}%`).toBeCloseTo(pounds(row.producer), 6)
        expect(get('Recoupment Schedule', `${c}${refs.royTotRow}`), `royalties ${row.pct}%`).toBeCloseTo(pounds(row.royalties), 6)
        expect(get('Recoupment Schedule', `${c}${refs.royTotRow + 2}`), `profit ${row.pct}%`).toBeCloseTo(pounds(row.profit), 6)
        const wtr = get('Recoupment Schedule', `${c}${refs.royTotRow + 3}`)
        if (row.weeksToRecoup === null) expect(wtr).toBe('—')
        else expect(wtr).toBeCloseTo(row.weeksToRecoup, 6)
        expect(get('Recoupment Schedule', `${c}${refs.royTotRow + 4}`), `run ${row.pct}%`).toBeCloseTo(pounds(row.runProfit), 6)
      })
    })
  }
})

describe('excel export, fully funded', () => {
  it('shows 0 weeks to recoup when other income covers pre-production', async () => {
    const totals = showTotals(LINES, EXP, S, SHOW)
    const inc = [{ ...INC[0], amount_pence: totals.preTotal + 100 }]
    const ttr = ttrEstimate(LINES, S, SHOW)
    const runInputs = { show: SHOW, royalties: ROY, otherIncome: inc, preTotal: totals.preTotal, weeklyRunning: totals.weekly, performances: [], ttrCredit: ttr.towardsRecoup }
    const d = exportData({ show: SHOW, settings: S, lines: LINES, totals, ttr, expenses: EXP, performances: [], royalties: ROY, incomeLines: inc, runInputs })
    const wb = await buildWorkbook(d)
    const get = recalc(wb)
    expect(get('Recoupment Schedule', `B${refsOf(wb).royTotRow + 3}`)).toBe(0)
    expect(d.schedule[0].weeksToRecoup).toBe(0)
  })
})
