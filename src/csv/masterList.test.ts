import { describe, expect, it } from 'vitest'
import type { MasterLine } from '../lib/types'
import { diffMaster, parseMasterCsv, TEMPLATE_CSV } from './masterList'

describe('parseMasterCsv', () => {
  it('parses the template', () => {
    const r = parseMasterCsv(TEMPLATE_CSV)
    expect(r.errors).toEqual([])
    expect(r.lines).toHaveLength(4)
    expect(r.lines[0]).toMatchObject({ department: 'Creative Team', calc_type: 'people', default_vat_rate: 0 })
  })
  it('applies defaults, aliases and reports bad rows', () => {
    const r = parseMasterCsv('﻿Department,Name,Calc Type,VAT rate\nSet,Build,,\nCast,Actors,person,\nLX,Hire,qty,20%\nSound,,fixed,\nWardrobe,Hire,bogus,\nPress,PR,fixed,abc\n')
    expect(r.lines.map((l) => [l.name, l.calc_type, l.default_vat_rate])).toEqual([
      ['Build', 'fixed', 20], ['Actors', 'people', 0], ['Hire', 'qty_rate', 20],
    ])
    expect(r.errors.map((e) => e.row)).toEqual([5, 6, 7])
  })
  it('rejects a CSV without required columns', () => {
    expect(parseMasterCsv('foo,bar\n1,2').errors[0].message).toMatch(/department/)
  })
})

describe('diffMaster', () => {
  const ex = (o: Partial<MasterLine>): MasterLine => ({
    id: o.name ?? 'x', code: null, department: 'Set', name: 'Build', calc_type: 'fixed', unit: null,
    default_vat_rate: 20, cashflow_phase: null, notes: null, sort_order: 0, active: true, ...o,
  })
  it('matches by code then by department + name', () => {
    const existing = [ex({ id: '1', code: 'S1', name: 'Build' }), ex({ id: '2', name: 'Paint', sort_order: 1 }), ex({ id: '3', name: 'Gone', sort_order: 2 })]
    const { lines } = parseMasterCsv('department,name,code\nSet,Build renamed,S1\nSet,Paint,\nSet,New,\n')
    const d = diffMaster(existing, lines)
    expect(d.changed.map((c) => [c.existing.id, c.fields])).toEqual([['1', ['name']]])
    expect(d.unchanged.map((u) => u.id)).toEqual(['2'])
    expect(d.added.map((a) => a.name)).toEqual(['New'])
    expect(d.missing.map((m) => m.id)).toEqual(['3'])
  })
})
