import { describe, expect, it } from 'vitest'
import { formatGBP, parseGBP, penceToInput } from '../lib/money'
import { DEFAULT_SETTINGS, type BudgetLine, type Expense } from '../lib/types'
import { lineBreakdown } from './lineCost'
import { weeklyOnCosts } from './oncosts'
import { showTotals } from './totals'
import { budgetBasis, splitGross } from './vat'

const S = DEFAULT_SETTINGS
const all = { holiday: true, employer_ni: true, pension: true }

const line = (over: Partial<BudgetLine>): BudgetLine => ({
  id: 'l1', version_id: 'v', master_line_id: null, department: 'Set', name: 'Build', sort_order: 0,
  calc_type: 'fixed', unit: null, decision: 'include', qty: 1, unit_rate_pence: 0, weeks: 1,
  holiday: true, employer_ni: true, pension: true, per_diem_pence: 0, per_diem_days: 0,
  vat_rate: 20, cashflow_phase: null, notes: null, decided_at: null,
  source: 'master', company_key: null, skipped_by_company: false, ...over,
})
const exp = (over: Partial<Expense>): Expense => ({
  id: 'e', show_id: 's', budget_line_id: 'l1', spent_on: '2026-01-01', supplier: null,
  net_pence: 0, vat_pence: 0, gross_pence: 0, status: 'paid', note: null, created_at: '', ...over,
})

describe('money', () => {
  it('parses and formats', () => {
    expect(parseGBP('£1,234.5')).toBe(123450)
    expect(parseGBP('abc')).toBeNull()
    expect(parseGBP('')).toBeNull()
    expect(formatGBP(123450)).toBe('£1,234.50')
    expect(penceToInput(120000)).toBe('1200')
    expect(penceToInput(12345)).toBe('123.45')
  })
})

describe('vat', () => {
  it('budgets net when registered and gross when not', () => {
    expect(budgetBasis(10000, 20, true)).toBe(10000)
    expect(budgetBasis(10000, 20, false)).toBe(12000)
  })
  it('splits gross', () => {
    expect(splitGross(12000, 20)).toEqual({ net: 10000, vat: 2000 })
    expect(splitGross(500, 0)).toEqual({ net: 500, vat: 0 })
  })
})

describe('on-costs', () => {
  it('charges NI only above the weekly threshold', () => {
    const below = weeklyOnCosts(8000, S, all)
    expect(below.employerNi).toBe(0)
    // £600/wk: holiday 72.42, NI on (600+72.42-96)*15% = 86.46, pension 18
    const w = weeklyOnCosts(60000, S, all)
    expect(w.holiday).toBe(7242)
    expect(w.employerNi).toBe(8646)
    expect(w.pension).toBe(1800)
    expect(w.total).toBe(60000 + 7242 + 8646 + 1800)
  })
  it('respects flags', () => {
    expect(weeklyOnCosts(60000, S, { holiday: false, employer_ni: false, pension: false }).total).toBe(60000)
  })
})

describe('line cost', () => {
  it('fixed and qty × rate', () => {
    expect(lineBreakdown(line({ unit_rate_pence: 50000 }), S, true).cost).toBe(50000)
    expect(lineBreakdown(line({ unit_rate_pence: 50000 }), S, false).cost).toBe(60000)
    expect(lineBreakdown(line({ calc_type: 'qty_rate', qty: 3, unit_rate_pence: 2500 }), S, true).cost).toBe(7500)
  })
  it('people: qty × weeks × loaded weekly + per diems', () => {
    const b = lineBreakdown(
      line({ calc_type: 'people', qty: 4, weeks: 5, unit_rate_pence: 60000, per_diem_pence: 2000, per_diem_days: 10, vat_rate: 0 }),
      S, false,
    )
    const weekly = 60000 + 7242 + 8646 + 1800
    expect(b.perDiems).toBe(4 * 2000 * 10)
    expect(b.cost).toBe(4 * 5 * weekly + 80000)
  })
})

describe('show totals', () => {
  it('sums included lines, contingency and actuals', () => {
    const lines = [
      line({ id: 'a', unit_rate_pence: 100000 }),
      line({ id: 'b', department: 'Cast', unit_rate_pence: 50000 }),
      line({ id: 'c', decision: 'skip', unit_rate_pence: 99999 }),
    ]
    const t = showTotals(lines, [exp({ budget_line_id: 'a', net_pence: 20000, gross_pence: 24000 }), exp({ budget_line_id: null, net_pence: 1000, gross_pence: 1200 })], S, { vat_registered: true, contingency_pct: 10 })
    expect(t.subtotal).toBe(150000)
    expect(t.contingency).toBe(15000)
    expect(t.total).toBe(165000)
    expect(t.actual).toBe(21000)
    expect(t.unallocated).toBe(1000)
    expect(t.departments.find((d) => d.department === 'Set')!.remaining).toBe(80000)
    expect(t.departments.flatMap((d) => d.lines).some((l) => l.line.id === 'c')).toBe(false)
  })
  it('uses gross actuals when not VAT registered', () => {
    const t = showTotals([line({ unit_rate_pence: 10000 })], [exp({ net_pence: 1000, gross_pence: 1200 })], S, { vat_registered: false, contingency_pct: 0 })
    expect(t.subtotal).toBe(12000)
    expect(t.actual).toBe(1200)
  })
})
