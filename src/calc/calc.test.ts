import { describe, expect, it } from 'vitest'
import { formatGBP, parseGBP, penceToInput } from '../lib/money'
import { timeline } from '../lib/timeline'
import { DEFAULT_SETTINGS, type Expense } from '../lib/types'
import { line, SHOW } from '../test/fixtures'
import { lineBreakdown } from './lineCost'
import { weeklyOnCosts } from './oncosts'
import { showTotals } from './totals'
import { budgetBasis, splitGross } from './vat'

const S = DEFAULT_SETTINGS
const all = { holiday: true, employer_ni: true, pension: true }
const exp = (over: Partial<Expense>): Expense => ({
  id: 'e', show_id: 's', budget_line_id: 'l1', spent_on: '2026-01-01', supplier: null,
  net_pence: 0, vat_pence: 0, gross_pence: 0, status: 'paid', note: null, created_at: '', ...over,
})

describe('money', () => {
  it('parses and formats', () => {
    expect(parseGBP('£1,234.5')).toBe(123450)
    expect(parseGBP('abc')).toBeNull()
    expect(formatGBP(123450)).toBe('£1,234.50')
    expect(penceToInput(120000)).toBe('1200')
  })
})

describe('vat', () => {
  it('budgets net when registered and gross when not', () => {
    expect(budgetBasis(10000, 20, true)).toBe(10000)
    expect(budgetBasis(10000, 20, false)).toBe(12000)
    expect(splitGross(12000, 20)).toEqual({ net: 10000, vat: 2000 })
  })
})

describe('timeline', () => {
  it('derives blocks and dates from start + weeks', () => {
    const t = timeline(SHOW)
    expect(t).toMatchObject({ techStart: '2027-02-01', firstPerf: '2027-02-04', runStart: '2027-02-08', closing: '2027-02-27', end: '2027-02-28', runningWeeks: 4, totalWeeks: 8 })
    expect(timeline({ ...SHOW, tech_weeks: 0 }).firstPerf).toBe('2027-02-01')
    expect(timeline({ ...SHOW, first_perf: '2027-02-03' }).firstPerf).toBe('2027-02-03')
    expect(timeline({ ...SHOW, rehearsal_start: null }).closing).toBeNull()
  })
  it('half weeks are 3 days', () => {
    const t = timeline({ ...SHOW, rehearsal_weeks: 3.5, tech_weeks: 0.5, run_weeks: 4 })
    // Rehearsals Mon 4 Jan – Wed 27 Jan, tech/previews Thu 28 – Sun 31, run from Mon 1 Feb.
    expect(t).toMatchObject({ techStart: '2027-01-28', runStart: '2027-02-01', runningWeeks: 4.5, totalWeeks: 8 })
    expect(t.firstPerf).toBe('2027-01-30') // Saturday
    // Half-week rehearsals from a Monday put tech on a Thursday; previews start Sunday → moved to Monday.
    expect(timeline({ ...SHOW, rehearsal_weeks: 3.5 }).firstPerf).toBe('2027-02-01')
    expect(t.end).toBe('2027-02-28')
  })
  it('closing is the last performance day in the pattern', () => {
    const pattern = { eve: [1, 2, 3, 4, 5, 6], mat: [6], eve_time: '', mat_time: '' }
    expect(timeline({ ...SHOW, perf_pattern: pattern }).closing).toBe('2027-02-27') // Saturday
  })
  it('works back from a closing date', () => {
    const t = timeline({ ...SHOW, rehearsal_start: null, timeline_anchor: 'closing', closing: '2027-02-27' })
    expect(t.start).toBe('2027-01-04') // 8 weeks back from Sunday 28 Feb
    expect(t.closing).toBe('2027-02-27')
    const half = timeline({ ...SHOW, rehearsal_weeks: 3.5, rehearsal_start: null, timeline_anchor: 'closing', closing: '2027-02-27' })
    expect(half.start).toBe('2027-01-08') // half a week shorter, so it starts 3 days later
    expect(half.techStart).toBe('2027-02-01')
  })
})

describe('on-costs', () => {
  it('charges NI only above the weekly threshold', () => {
    expect(weeklyOnCosts(8000, S, all).employerNi).toBe(0)
    const w = weeklyOnCosts(60000, S, all)
    expect([w.holiday, w.employerNi, w.pension]).toEqual([7242, 8646, 1800])
  })
})

describe('line cost', () => {
  it('pre-production No × Rate × X, VAT basis', () => {
    expect(lineBreakdown(line({ pre_rate_pence: 50000, pre_x: 1 }), S, SHOW).total).toBe(50000)
    expect(lineBreakdown(line({ pre_rate_pence: 50000, pre_x: 1 }), S, { ...SHOW, vat_registered: false }).total).toBe(60000)
    expect(lineBreakdown(line({ pre_qty: 3, pre_rate_pence: 2500, pre_x: 2 }), S, SHOW).pre.cost).toBe(15000)
  })
  it('weekly running × running weeks', () => {
    const b = lineBreakdown(line({ run_qty: 1, run_rate_pence: 90560, run_x: 1 }), S, SHOW)
    expect(b.week.cost).toBe(90560)
    expect(b.running).toBe(90560 * 4)
    expect(b.total).toBe(90560 * 4)
  })
  it('wages: rehearsal weeks by default, on-costs on both sections', () => {
    const loaded = 60000 + 7242 + 8646 + 1800
    const b = lineBreakdown(line({ wages: true, pre_x: null, pre_qty: 2, pre_rate_pence: 60000, run_qty: 2, run_rate_pence: 60000, vat_rate: 0 }), S, SHOW)
    expect(b.preX).toBe(4)
    expect(b.pre.cost).toBe(2 * 4 * loaded)
    expect(b.week.cost).toBe(2 * loaded)
    expect(b.total).toBe(2 * 4 * loaded + 2 * loaded * 4)
    expect(lineBreakdown(line({ wages: true, pre_rate_pence: 60000, pre_x: 2 }), S, SHOW).preX).toBe(2)
  })
})

describe('show totals', () => {
  it('splits pre-production, contingency, weekly running and capitalisation', () => {
    const lines = [
      line({ id: 'a', pre_rate_pence: 100000, pre_x: 1 }),
      line({ id: 'b', department: 'Theatre', run_rate_pence: 50000 }),
      line({ id: 'c', decision: 'skip', pre_rate_pence: 99999 }),
    ]
    const t = showTotals(lines, [exp({ budget_line_id: 'a', net_pence: 20000, gross_pence: 24000 }), exp({ budget_line_id: null, net_pence: 1000 })], S, SHOW)
    expect(t.preSubtotal).toBe(100000)
    expect(t.contingency).toBe(10000)
    expect(t.preTotal).toBe(110000)
    expect(t.weekly).toBe(50000)
    expect(t.running).toBe(200000)
    expect(t.total).toBe(310000)
    expect(t.capitalisation).toBe(110000 + 100000)
    expect(t.actual).toBe(21000)
    expect(t.departments.find((d) => d.department === 'Set')!.remaining).toBe(80000)
  })
})

describe('rehearsal-linked costs', () => {
  it('a blank X follows the rehearsal weeks, so fewer weeks cost less', () => {
    const room = line({ name: 'Rehearsal Room', pre_rate_pence: 50000, pre_x: null })
    const fixed = line({ name: 'Set build', pre_rate_pence: 50000, pre_x: 1 })
    const short = { ...SHOW, rehearsal_weeks: 3 }
    expect(lineBreakdown(room, S, SHOW).pre.cost).toBe(200000)
    expect(lineBreakdown(room, S, short).pre.cost).toBe(150000)
    expect(lineBreakdown(fixed, S, short).pre.cost).toBe(50000)
    const cast = line({ wages: true, pre_x: null, pre_rate_pence: 60000, vat_rate: 0 })
    expect(lineBreakdown(cast, S, short).pre.cost).toBeLessThan(lineBreakdown(cast, S, SHOW).pre.cost)
  })
})

describe('line parts add up', () => {
  it('pay + holiday + NI + pension + VAT = total, for the ODO principal', () => {
    // 1 × £649.93 × 3 weeks: the case that looked wrong in the export.
    const b = lineBreakdown(line({ wages: true, pre_qty: 1, pre_rate_pence: 64993, pre_x: 3, vat_rate: 0 }), S, SHOW)
    expect(b.pre.parts).toEqual({ pay: 194979, holiday: 23535, ni: 28458, pension: 5850, vat: 0 })
    expect(b.pre.cost).toBe(252822) // £2,528.22, as in the export
  })
  it('VAT is its own part when not registered, and running parts add up', () => {
    const b = lineBreakdown(line({ pre_rate_pence: 33333, pre_x: 1, run_rate_pence: 90567, run_x: 1 }), S, { ...SHOW, vat_registered: false, run_weeks: 3.5 })
    expect(b.pre.parts.vat).toBe(6667)
    expect(b.pre.cost).toBe(33333 + 6667)
    const r = b.runningParts
    expect(r.pay + r.holiday + r.ni + r.pension + r.vat).toBe(b.running)
  })
})
