import type { MasterLine } from '../lib/types'

export interface TextLine { department: string; name: string; wages: boolean; ttr: boolean; default_vat_rate: number; sort_order: number }
export interface TextParse { lines: TextLine[]; errors: { line: number; text: string; message: string }[] }

const WAGES_DEPT = /salar|wage|\bcast\b|stage manag|crew|musician|band|ensemble|wardrobe (&|and )?hair staff|technical staff|company manag/i
const WAGES_NAME = /\bactors?\b|principal|ensemble|understud|swing|stage manager|\b[acd]sm\b|company manager|dresser|\bcrew\b|\blx ?\d|sound ?\d|musician|musical director|chaperone|wardrobe (mistress|master|deputy|assistant)/i

const NOT_CORE = /press|marketing|advertis|publicity|public relations|\bpr\b|admin|insurance|legal|accounting|audit|bank|financ|interest|sundry|royalt|front of house|box office|deposit/i

/** Per-week rehearsal costs that should scale with the rehearsal weeks (wages always do). */
export const guessFollowsRehearsals = (name: string) => /rehearsal (room|space|studio|venue|hire)|rehearsal (pianist|musician|accompanist)/i.test(name)

/** Guess whether a line counts as Theatre Tax Relief core expenditure. Changeable later. */
export const guessTtr = (department: string, name: string) => !NOT_CORE.test(`${department} ${name}`)

/** Guess whether a line is wages (adds holiday, NI and pension). Changeable later. */
export const guessWages = (department: string, name: string) => WAGES_DEPT.test(department) || WAGES_NAME.test(name)

/**
 * Parse a pasted master list. Each line is one of:
 *   Department, Name        (or a tab, as pasted from a spreadsheet)
 *   Department: Name
 *   Department:             (a heading; following plain lines belong to it)
 *   Name                    (under a heading)
 * Lines starting with # are ignored.
 */
export function parseMasterText(text: string): TextParse {
  const lines: TextLine[] = []
  const errors: TextParse['errors'] = []
  const seen = new Set<string>()
  let heading: string | null = null
  text.split(/\r?\n/).forEach((raw, i) => {
    const t = raw.trim()
    // A blank line ends a heading's block.
    if (!t) {
      heading = null
      return
    }
    if (t.startsWith('#')) return
    let department: string | null = null
    let name: string | null = null
    const newHeading = t.match(/^(.+?)\s*:$/)
    const tab = t.match(/^([^\t]+?)\s*\t\s*(.+)$/)
    const sep = t.match(/^([^,:]+?)\s*[,:]\s*(.+)$/)
    if (newHeading) {
      heading = newHeading[1].trim()
      return
    } else if (tab) {
      department = tab[1].trim()
      name = tab[2].trim()
    } else if (heading) {
      // Inside a heading block every line is a name, commas and all.
      department = heading
      name = t
    } else if (sep) {
      department = sep[1].trim()
      name = sep[2].trim()
    }
    if (!department || !name) {
      errors.push({ line: i + 1, text: t, message: 'Needs a department: write "Department, Name" or put it under a "Department:" heading.' })
      return
    }
    const key = `${department.toLowerCase()}|${name.toLowerCase()}`
    if (seen.has(key)) return
    seen.add(key)
    const wages = guessWages(department, name)
    lines.push({ department, name, wages, ttr: guessTtr(department, name), default_vat_rate: wages ? 0 : 20, sort_order: lines.length })
  })
  return { lines, errors }
}

/** The master list as editable text, grouped under department headings. */
export function masterToText(lines: Pick<MasterLine, 'department' | 'name' | 'active'>[]): string {
  const out: string[] = []
  let dept: string | null = null
  for (const l of lines.filter((x) => x.active)) {
    if (l.department !== dept) {
      if (out.length) out.push('')
      out.push(`${l.department}:`)
      dept = l.department
    }
    out.push(l.name)
  }
  return out.join('\n')
}

const keyOf = (l: { department: string; name: string }) => `${l.department.toLowerCase()}|${l.name.toLowerCase()}`

export interface MasterTextDiff {
  added: TextLine[]
  /** Existing lines kept (re-ordered, re-cased or restored). */
  kept: { existing: MasterLine; next: TextLine }[]
  /** Active lines no longer in the text: archived. */
  removed: MasterLine[]
}

export function diffMasterText(existing: MasterLine[], next: TextLine[]): MasterTextDiff {
  const byKey = new Map(existing.map((e) => [keyOf(e), e]))
  const used = new Set<string>()
  const diff: MasterTextDiff = { added: [], kept: [], removed: [] }
  for (const n of next) {
    const e = byKey.get(keyOf(n))
    if (e) {
      used.add(e.id)
      diff.kept.push({ existing: e, next: n })
    } else diff.added.push(n)
  }
  diff.removed = existing.filter((e) => e.active && !used.has(e.id))
  return diff
}

/**
 * Account codes in the house style: departments 4100, 4200 … in order, lines 4100.001, 4100.002 …
 * Generated from the order, never typed.
 */
export function accountCodes(lines: { id: string; department: string }[]): { dept: Map<string, string>; line: Map<string, string> } {
  const dept = new Map<string, string>()
  const line = new Map<string, string>()
  const count = new Map<string, number>()
  for (const l of lines) {
    if (!dept.has(l.department)) dept.set(l.department, String(4100 + dept.size * 100))
    const n = (count.get(l.department) ?? 0) + 1
    count.set(l.department, n)
    line.set(l.id, `${dept.get(l.department)}.${String(n).padStart(3, '0')}`)
  }
  return { dept, line }
}
