import { describe, expect, it } from 'vitest'
import type { MasterLine } from '../lib/types'
import exampleList from '../../examples/master-list.txt?raw'
import { accountCodes, diffMasterText, masterToText, parseMasterText } from './masterText'

describe('parseMasterText', () => {
  it('accepts commas, colons, tabs and headings', () => {
    const r = parseMasterText('Fees, Director\nFees: Lighting Designer\nPhysical Production\tSet Adaptation\n\nSalaries:\nCast / Principals\nStage Manager\n# ignore me\nOrphan line before nothing')
    expect(r.lines.map((l) => [l.department, l.name, l.wages])).toEqual([
      ['Fees', 'Director', false],
      ['Fees', 'Lighting Designer', false],
      ['Physical Production', 'Set Adaptation', false],
      ['Salaries', 'Cast / Principals', true],
      ['Salaries', 'Stage Manager', true],
      ['Salaries', 'Orphan line before nothing', true],
    ])
    expect(r.lines[3].default_vat_rate).toBe(0)
  })
  it('reports a plain line with no department and drops duplicates', () => {
    const r = parseMasterText('Lonely\nSet, Build\nset, build')
    expect(r.errors.map((e) => e.line)).toEqual([1])
    expect(r.lines.length).toBe(1)
  })
  it('round-trips through text', () => {
    const lines = parseMasterText('A, one\nA, two\nB, three').lines.map((l) => ({ ...l, active: true }))
    expect(parseMasterText(masterToText(lines)).lines.map((l) => l.name)).toEqual(['one', 'two', 'three'])
  })
})

describe('diff + codes', () => {
  const ex = (o: Partial<MasterLine>): MasterLine => ({ id: o.name!, department: 'Set', name: 'x', wages: false, ttr: true, default_vat_rate: 20, notes: null, sort_order: 0, active: true, ...o })
  it('matches by department + name, archives the rest', () => {
    const d = diffMasterText([ex({ name: 'Build' }), ex({ name: 'Paint' })], parseMasterText('set, build\nSet, New').lines)
    expect(d.kept.map((k) => k.existing.id)).toEqual(['Build'])
    expect(d.added.map((a) => a.name)).toEqual(['New'])
    expect(d.removed.map((r) => r.id)).toEqual(['Paint'])
  })
  it('generates house-style account codes', () => {
    const c = accountCodes([{ id: 'a', department: 'Fees' }, { id: 'b', department: 'Fees' }, { id: 'c', department: 'Theatre' }])
    expect([...c.line.values()]).toEqual(['4100.001', '4100.002', '4200.001'])
    expect(c.dept.get('Theatre')).toBe('4200')
  })
})

describe('example master list', () => {
  it('parses cleanly', () => {
    const r = parseMasterText(exampleList)
    expect(r.errors).toEqual([])
    expect(r.lines.length).toBe(230)
    expect(new Set(r.lines.map((l) => l.department)).size).toBe(10)
    expect(r.lines.find((l) => l.name === 'Cast / Principals')?.wages).toBe(true)
    expect(r.lines.find((l) => l.name === 'Director')?.wages).toBe(false)
  })
})

describe('heading blocks', () => {
  it('keeps commas inside names under a heading, until a blank line', () => {
    const r = parseMasterText('Office:\nPhone, Fax & Couriers\n\nTheatre, Rental')
    expect(r.lines.map((l) => [l.department, l.name])).toEqual([['Office', 'Phone, Fax & Couriers'], ['Theatre', 'Rental']])
  })
})
