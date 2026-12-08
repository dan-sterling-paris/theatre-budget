import { describe, expect, it } from 'vitest'
import { guessTtr } from '../master/masterText'
import { DEFAULT_SETTINGS } from '../lib/types'
import { line, SHOW } from '../test/fixtures'
import { ttrEstimate } from './ttr'

const S = DEFAULT_SETTINGS
const show = { ...SHOW, ttr_enabled: true, ttr_touring: false, ttr_in_recoup: true }

describe('guessTtr', () => {
  it('excludes marketing, admin and finance; keeps production and wages', () => {
    expect(guessTtr('Physical Production', 'Set Adaptation')).toBe(true)
    expect(guessTtr('Salaries', 'Cast / Principals')).toBe(true)
    expect(guessTtr('Press & Marketing', 'Printed Materials')).toBe(false)
    expect(guessTtr('General & Administrative', 'General Management Fee')).toBe(false)
    expect(guessTtr('Press & Marketing', 'Public Relations Fees')).toBe(false)
    expect(guessTtr('Fees', 'Sound Designer')).toBe(true)
  })
})

describe('ttrEstimate', () => {
  const lines = [
    line({ id: 'set', pre_rate_pence: 1000000, pre_x: 1, run_rate_pence: 50000 }),
    line({ id: 'mkt', department: 'Press & Marketing', name: 'Print', ttr: false, pre_rate_pence: 500000, pre_x: 1 }),
    line({ id: 'abroad', name: 'Costumes made abroad', pre_rate_pence: 200000, pre_x: 1, ttr_uk_pct: 0 }),
    line({ id: 'skip', decision: 'skip', pre_rate_pence: 999999, pre_x: 1 }),
  ]
  it('40% of UK core, running costs and excluded lines ignored', () => {
    const t = ttrEstimate(lines, S, show)
    expect(t.core).toBe(1200000)
    expect(t.ukCore).toBe(1000000)
    expect(t.cap).toBe(960000) // 80% of core binds
    expect(t.qualifying).toBe(960000)
    expect(t.credit).toBe(384000)
    expect(t.towardsRecoup).toBe(384000)
  })
  it('touring rate, cap not binding', () => {
    const t = ttrEstimate([lines[0]], S, { ...show, ttr_touring: true })
    expect(t.qualifying).toBe(800000) // cap = 80% of 10,000 = 8,000 < UK 10,000 → capped
    expect(t.credit).toBe(360000)
    const half = ttrEstimate([line({ pre_rate_pence: 1000000, pre_x: 1, ttr_uk_pct: 50 })], S, show)
    expect(half.qualifying).toBe(500000)
    expect(half.credit).toBe(200000)
  })
  it('switched off or left out of recoupment', () => {
    expect(ttrEstimate(lines, S, { ...show, ttr_enabled: false }).credit).toBe(0)
    const t = ttrEstimate(lines, S, { ...show, ttr_in_recoup: false })
    expect(t.credit).toBe(384000)
    expect(t.towardsRecoup).toBe(0)
  })
})
