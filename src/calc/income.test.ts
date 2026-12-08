import { describe, expect, it } from 'vitest'
import { DEFAULT_PATTERN } from '../lib/types'
import { breakEven, generatePerformances, recoupmentSchedule, runSummary, solvePct, weekAt, type IncomeShow } from './income'

// Mirrors the example recoupment schedule: 100 seats, 6 perfs/week, £25 net-tier ticket,
// theatre rent 30% with a £600 minimum, 7% box office charges.
const SHOW: IncomeShow = {
  rehearsal_start: '2027-01-04', rehearsal_weeks: 2, tech_weeks: 0, run_weeks: 5, first_perf: null,
  capacity: 100, avg_ticket_pence: 2500, sold_pct: 60, ticket_vat: true, booking_fee_pct: 7,
  perf_pattern: { ...DEFAULT_PATTERN, eve: [1, 2, 3, 4, 5, 6], mat: [] },
  deal_type: 'split', venue_pct: 30, venue_min_pence: 60000, producer_guarantee_pence: 0,
  guarantee_fee_pence: 0, guarantee_per: 'week', coprod_share_pct: 100,
}

describe('performances', () => {
  it('follows the weekly pattern between first performance and closing', () => {
    const p = generatePerformances({ ...DEFAULT_PATTERN }, '2027-02-01', '2027-02-07') // Mon–Sun
    expect(p.length).toBe(8) // Mon–Sat eves + Thu, Sat mats
    expect(p.filter((x) => x.kind === 'mat').map((x) => x.perf_date)).toEqual(['2027-02-04', '2027-02-06'])
  })
})

describe('weekly recoupment maths', () => {
  it('matches the spreadsheet at 100%', () => {
    const w = weekAt(SHOW, 100, [], 300000)
    expect(w.gross).toBe(1500000) // 100 × 6 × £25
    expect(w.nbor).toBe(1250000) // ÷ 1.2
    expect(w.venue).toBe(375000) // 30%
    expect(w.charges).toBe(87500) // 7%
    expect(w.producer).toBe(1250000 - 375000 - 87500)
    expect(w.profit).toBe(1250000 - 375000 - 87500 - 300000)
  })
  it('applies the venue minimum when sales are low', () => {
    expect(weekAt(SHOW, 10, [], 0).venue).toBe(60000)
  })
  it('royalties on NBOR or GBOR', () => {
    const w = weekAt(SHOW, 100, [{ name: 'Author', pct: 8, base: 'nbor' }, { name: 'Director', pct: 2, base: 'gbor' }], 0)
    expect(w.royalties).toBe(100000 + 30000)
  })
  it('hire keeps 100% of NBOR less charges; guarantee pays the fee', () => {
    expect(weekAt({ ...SHOW, deal_type: 'hire' }, 100, [], 0).producer).toBe(1250000 - 87500)
    expect(weekAt({ ...SHOW, deal_type: 'guarantee', guarantee_fee_pence: 500000 }, 10, [], 0).producer).toBe(500000)
    expect(weekAt({ ...SHOW, deal_type: 'guarantee', guarantee_fee_pence: 500000, guarantee_per: 'run' }, 10, [], 0).producer).toBe(100000)
  })
  it('producer guarantee floors the split', () => {
    expect(weekAt({ ...SHOW, producer_guarantee_pence: 400000 }, 10, [], 0).producer).toBe(400000)
  })
})

describe('run, break-even, recoupment', () => {
  const inp = { show: SHOW, royalties: [], otherIncome: [{ amount_pence: 100000 }], preTotal: 2100000, weeklyRunning: 300000 }
  it('sums weeks, recoups and shares', () => {
    const r = runSummary(inp, 100)
    expect(r.weeks.length).toBe(5)
    expect(r.recoupable).toBe(2000000)
    const weekly = 1250000 - 375000 - 87500 - 300000
    expect(r.net).toBe(weekly * 5 - 2000000)
    expect(r.recoupWeek).toBe(Math.ceil(2000000 / weekly))
    expect(runSummary({ ...inp, show: { ...SHOW, coprod_share_pct: 50 } }, 100).yourShare).toBe(Math.round((weekly * 5 - 2000000) / 2))
  })
  it('uses entered box office over the projection', () => {
    const perfs = generatePerformances(SHOW.perf_pattern, '2027-01-18', '2027-02-21').map((p) => ({ ...p, capacity: null, entered: false, gross_pence: 0 }))
    perfs[0] = { ...perfs[0], entered: true, gross_pence: 0 }
    const projected = runSummary({ ...inp, performances: perfs.map((p) => ({ ...p, entered: false })) }, 100).gross
    expect(runSummary({ ...inp, performances: perfs }, 100).gross).toBe(projected - 250000)
  })
  it('solves break-even', () => {
    expect(solvePct((p) => p - 42)).toBeCloseTo(42, 0)
    expect(solvePct(() => -1)).toBeNull()
    const be = breakEven(inp)
    expect(weekAt(SHOW, be.weeklyPct!, [], 300000).profit).toBeGreaterThanOrEqual(0)
    expect(weekAt(SHOW, be.weeklyPct! - 0.5, [], 300000).profit).toBeLessThan(0)
    expect(be.recoupPct!).toBeGreaterThan(be.weeklyPct!)
  })
  it('builds the schedule from 100% to 10%', () => {
    const rows = recoupmentSchedule(inp, 2000000)
    expect(rows.map((r) => r.pct)).toEqual([100, 90, 80, 70, 60, 50, 40, 30, 20, 10])
    expect(rows[0].weeksToRecoup).toBe(Math.ceil((2000000 / rows[0].profit) * 4) / 4)
    expect(rows[9].weeksToRecoup).toBeNull()
  })
})

describe('TTR in the run', () => {
  it('reduces the amount to recoup', () => {
    const inp = { show: SHOW, royalties: [], otherIncome: [{ amount_pence: 100000 }], preTotal: 2100000, weeklyRunning: 300000 }
    const without = runSummary(inp, 100)
    const withTtr = runSummary({ ...inp, ttrCredit: 500000 }, 100)
    expect(withTtr.recoupable).toBe(without.recoupable - 500000)
    expect(withTtr.net).toBe(without.net + 500000)
    expect(breakEven({ ...inp, ttrCredit: 500000 }).recoupPct!).toBeLessThan(breakEven(inp).recoupPct!)
  })
})
