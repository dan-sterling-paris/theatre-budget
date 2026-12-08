import { describe, expect, it } from 'vitest'
import { showTotals } from '../calc/totals'
import { accountCodes } from '../master/masterText'
import { DEFAULT_SETTINGS } from '../lib/types'
import { line, SHOW } from '../test/fixtures'
import { detailRows } from './detailRows'

const S = DEFAULT_SETTINGS
const LINES = [
  line({ id: 'p1', department: 'Salaries', name: 'Principal – Odd Dog Out', wages: true, pre_qty: 1, pre_rate_pence: 64993, pre_x: 3, run_rate_pence: 64993, vat_rate: 0 }),
  line({ id: 'lx', department: 'Salaries', name: 'LX 1', wages: true, holiday: false, pre_rate_pence: 61000, pre_x: 4, run_rate_pence: 61000, vat_rate: 0 }),
  line({ id: 'set', department: 'Physical Production', name: 'Set', pre_rate_pence: 123456, pre_x: 1, run_rate_pence: 3333, run_x: 0.5 }),
]

describe('detail rows add up', () => {
  for (const vat_registered of [true, false]) {
    it(`every line, department and total adds up (VAT registered: ${vat_registered})`, () => {
      const show = { ...SHOW, vat_registered, run_weeks: 3.5 }
      const totals = showTotals(LINES, [], S, show)
      const rows = detailRows(totals, accountCodes(LINES), S)
      const cols = ['pre', 'weekly', 'over'] as const
      // Within each line: line row + part rows = "=" row.
      let acc = { pre: 0, weekly: 0, over: 0 }
      let block = { pre: 0, weekly: 0, over: 0 }
      let parts = 0
      for (const r of rows) {
        if (r.kind === 'line') { block = { pre: r.pre ?? 0, weekly: r.weekly ?? 0, over: r.over ?? 0 }; parts = 0 }
        if (r.kind === 'part') { parts++; for (const c of cols) block[c] += r[c] ?? 0 }
        if (r.kind === 'total') for (const c of cols) expect(r[c] ?? 0, `${r.detail} ${c}`).toBe(block[c])
        if (r.kind === 'line' || r.kind === 'part') for (const c of cols) acc[c] += r[c] ?? 0
        if (r.kind === 'subtotal') { for (const c of cols) expect(r[c], `${r.detail} ${c}`).toBe(acc[c]); acc = { pre: 0, weekly: 0, over: 0 } }
      }
      const grand = rows.find((r) => r.kind === 'grand')!
      expect(grand.pre).toBe(totals.preSubtotal)
      expect(grand.weekly).toBe(totals.weekly)
      expect(grand.over).toBe(totals.running)
      // The ODO principal: £1,949.79 pay + £235.35 + £284.58 + £58.50 = £2,528.22.
      const i = rows.findIndex((r) => r.detail === 'Principal – Odd Dog Out')
      expect(rows[i].pre).toBe(194979)
      expect(rows.slice(i + 1, i + 4).map((r) => r.pre)).toEqual([23535, 28458, 5850])
      expect(rows[i + 4]).toMatchObject({ kind: 'total', pre: 252822 })
      expect(parts).toBeGreaterThanOrEqual(0)
    })
  }
})

describe('on-cost rows read as Qty × Rate × X', () => {
  it('each on-cost row equals its own Qty × Rate × X', () => {
    const totals = showTotals(LINES, [], S, SHOW)
    for (const r of detailRows(totals, accountCodes(LINES), S).filter((x) => x.kind === 'part' && x.preRate)) {
      expect(Math.round(r.preQty! * r.preRate! * r.preX!), r.detail).toBe(r.pre)
    }
    const rows = detailRows(totals, accountCodes(LINES), S)
    const hol = rows.find((r) => r.kind === 'part' && r.detail.includes('Holiday') && r.preRate === 7845)!
    expect([hol.preQty, hol.preRate, hol.preX, hol.pre]).toEqual([1, 7845, 3, 23535]) // 1 × £78.45 × 3 = £235.35
  })
})
