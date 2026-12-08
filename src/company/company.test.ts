import { describe, expect, it } from 'vitest'
import { OTHER_DEPT, parseCompany, planCompanySync } from './company'

describe('parseCompany', () => {
  it('reads department prefixes, dashes, blanks, comments and duplicates', () => {
    const m = parseCompany('Cast: Tom Hale - Actor\n\n# note\nCreative Team: Director – Jane Smith\nStage Management: DSM\nJo Bloggs - Producer\nCast: Actor\nCast: Actor\n')
    expect(m.map((x) => [x.department, x.label])).toEqual([
      ['Cast', 'Tom Hale – Actor'],
      ['Creative Team', 'Director – Jane Smith'],
      ['Stage Management', 'DSM'],
      [OTHER_DEPT, 'Jo Bloggs – Producer'],
      ['Cast', 'Actor'],
      ['Cast', 'Actor (2)'],
    ])
    expect(new Set(m.map((x) => x.key)).size).toBe(6)
  })
})

const line = (o: Record<string, unknown>) => ({
  id: 'x', department: 'Cast', name: 'Actors', calc_type: 'people' as const, source: 'master' as const,
  company_key: null, skipped_by_company: false, decision: 'pending' as const, sort_order: 0, ...o,
})

describe('planCompanySync', () => {
  const lines = [
    line({ id: 'actors', name: 'Actors', sort_order: 5 }),
    line({ id: 'dir', department: 'Creative Team', name: 'Director fee', sort_order: 1 }),
    line({ id: 'des', department: 'Creative Team', name: 'Lighting designer fee', sort_order: 2, skipped_by_company: true, decision: 'skip' }),
    line({ id: 'old', source: 'company', company_key: 'cast|old person - actor', name: 'Old Person – Actor' }),
    line({ id: 'keep', source: 'company', company_key: 'cast|tom hale - actor', name: 'Tom Hale – Actor' }),
  ]
  it('inserts new people, keeps existing, removes dropped and skips covered generic lines', () => {
    const p = planCompanySync(parseCompany('Cast: Tom Hale - Actor\nCast: Priya Shah - Actor\nCreative Team: Director - Jane Smith\nCreative Team: Choreographer'), lines)
    expect(p.insert.map((i) => [i.member.label, i.replaces, i.sort_order])).toEqual([
      ['Priya Shah – Actor', 'actors', 5.002],
      ['Director – Jane Smith', 'dir', 1.003],
      ['Choreographer', null, 0.004],
    ])
    expect(p.remove.map((l) => l.id)).toEqual(['old'])
    expect(p.skip.map((l) => l.id)).toEqual(['actors', 'dir'])
    expect(p.unskip.map((l) => l.id)).toEqual(['des'])
    expect(p.update).toEqual([{ id: 'keep', department: 'Cast', name: 'Tom Hale – Actor', sort_order: 5.001 }])
  })
})
