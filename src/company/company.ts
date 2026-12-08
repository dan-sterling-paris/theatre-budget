import type { BudgetLine } from '../lib/types'

export const OTHER_DEPT = 'Company – other'

export interface Member {
  /** Stable identity used to keep a person's line (and its rates) across edits. */
  key: string
  department: string
  /** As shown on the budget line, e.g. "Tom Hale – Actor". */
  label: string
  /** The words either side of the dash; either could be the role. */
  parts: string[]
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * Parse a free-text company list, one person per line:
 *   Cast: Tom Hale - Actor
 *   Creative Team: Director - Jane Smith
 *   Stage Management: DSM            (role only, name TBC)
 * Lines without a "Department:" prefix go into "Company – other". Lines starting with # are ignored.
 */
export function parseCompany(text: string): Member[] {
  const seen = new Map<string, number>()
  const members: Member[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const colon = line.indexOf(':')
    let department = colon > 0 ? line.slice(0, colon).trim() : ''
    const rest = (colon > 0 ? line.slice(colon + 1) : line).trim()
    if (!department) department = OTHER_DEPT
    if (!rest) continue
    const parts = rest.split(/\s+[-–—]\s+|\s*\|\s*/).map((p) => p.trim()).filter(Boolean)
    const base = `${norm(department)}|${norm(rest)}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    members.push({
      key: n === 1 ? base : `${base}#${n}`,
      department,
      label: parts.join(' – ') + (n === 1 ? '' : ` (${n})`),
      parts,
    })
  }
  return members
}

const STOP = new Set(['fee', 'fees', 'the', 'and', '&', 'wage', 'wages', 'salary', 'cost', 'costs'])
const words = (s: string) => norm(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter((w) => w && !STOP.has(w))
const singular = (w: string) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)

function sameRole(part: string, lineName: string): boolean {
  const a = words(part).map(singular)
  const b = words(lineName).map(singular)
  if (!a.length || !b.length) return false
  const contains = (x: string[], y: string[]) => y.every((w) => x.includes(w))
  return contains(a, b) || contains(b, a)
}

/** Find the generic master-sourced line in the same department that this person replaces. */
export function matchGenericLine(m: Member, lines: Pick<BudgetLine, 'id' | 'department' | 'name' | 'calc_type' | 'source'>[]): string | null {
  const candidates = lines.filter((l) => l.source === 'master' && norm(l.department) === norm(m.department))
  const hits = candidates.filter((l) => m.parts.some((p) => sameRole(p, l.name)))
  if (!hits.length) return null
  return (hits.find((l) => l.calc_type === 'people') ?? hits[0]).id
}

type SyncLine = Pick<
  BudgetLine,
  'id' | 'department' | 'name' | 'calc_type' | 'source' | 'company_key' | 'skipped_by_company' | 'decision' | 'sort_order'
>

export interface CompanyPlan {
  insert: { member: Member; sort_order: number; replaces: string | null }[]
  update: { id: string; department: string; name: string; sort_order: number }[]
  remove: SyncLine[]
  /** Generic lines now covered by a named person: set to skip. */
  skip: SyncLine[]
  /** Generic lines no longer covered by anyone: back to pending. */
  unskip: SyncLine[]
}

export function planCompanySync(members: Member[], lines: SyncLine[]): CompanyPlan {
  const companyLines = new Map(lines.filter((l) => l.source === 'company' && l.company_key).map((l) => [l.company_key!, l]))
  const plan: CompanyPlan = { insert: [], update: [], remove: [], skip: [], unskip: [] }
  const covered = new Set<string>()
  const byId = new Map(lines.map((l) => [l.id, l]))

  const deptStart = new Map<string, number>()
  for (const l of lines) {
    if (l.source !== 'master') continue
    const k = norm(l.department)
    deptStart.set(k, Math.min(deptStart.get(k) ?? Infinity, l.sort_order))
  }

  members.forEach((m, i) => {
    const replaces = matchGenericLine(m, lines)
    if (replaces) covered.add(replaces)
    // Sit just after the line it replaces, otherwise just before its department's first line,
    // keeping the order the list was typed in.
    const base = replaces ? byId.get(replaces)!.sort_order : (deptStart.get(norm(m.department)) ?? 0) - 1
    const sort_order = base + (i + 1) / 1000
    const existing = companyLines.get(m.key)
    if (existing) {
      companyLines.delete(m.key)
      if (existing.department !== m.department || existing.name !== m.label || existing.sort_order !== sort_order) {
        plan.update.push({ id: existing.id, department: m.department, name: m.label, sort_order })
      }
    } else {
      plan.insert.push({ member: m, sort_order, replaces })
    }
  })
  plan.remove = [...companyLines.values()]
  for (const l of lines) {
    if (l.source !== 'master') continue
    if (covered.has(l.id) && !l.skipped_by_company) plan.skip.push(l)
    if (!covered.has(l.id) && l.skipped_by_company) plan.unskip.push(l)
  }
  return plan
}

export const isEmptyPlan = (p: CompanyPlan) =>
  !p.insert.length && !p.update.length && !p.remove.length && !p.skip.length && !p.unskip.length

export const COMPANY_PLACEHOLDER = `Cast: Tom Hale - Actor
Cast: Priya Shah - Actor
Creative Team: Director - Jane Smith
Creative Team: Set & Costume Designer - TBC
Stage Management: DSM
Stage Management: ASM`
