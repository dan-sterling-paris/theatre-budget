import Papa from 'papaparse'
import type { CalcType, MasterLine } from '../lib/types'

export const CSV_COLUMNS = ['department', 'name', 'code', 'calc_type', 'unit', 'vat_rate', 'cashflow_phase', 'notes'] as const

export type ParsedLine = Pick<
  MasterLine,
  'code' | 'department' | 'name' | 'calc_type' | 'unit' | 'default_vat_rate' | 'cashflow_phase' | 'notes' | 'sort_order'
>

export interface ParseResult {
  lines: ParsedLine[]
  errors: { row: number; message: string }[]
}

const CALC_ALIASES: Record<string, CalcType> = {
  fixed: 'fixed', flat: 'fixed', lump: 'fixed', '': 'fixed',
  qty_rate: 'qty_rate', qty: 'qty_rate', quantity: 'qty_rate', rate: 'qty_rate', 'qty x rate': 'qty_rate',
  people: 'people', person: 'people', staff: 'people', fee: 'people', weekly: 'people',
}

const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const orNull = (v: string) => (v === '' ? null : v)

export function parseMasterCsv(text: string): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'),
  })
  const errors: ParseResult['errors'] = parsed.errors.map((e) => ({ row: (e.row ?? 0) + 2, message: e.message }))
  const fields = parsed.meta.fields ?? []
  if (!fields.includes('department') || !fields.includes('name')) {
    return { lines: [], errors: [{ row: 1, message: 'The CSV needs "department" and "name" columns.' }] }
  }

  const lines: ParsedLine[] = []
  parsed.data.forEach((r, i) => {
    const row = i + 2 // header is row 1
    const department = clean(r.department)
    const name = clean(r.name)
    if (!department || !name) {
      errors.push({ row, message: 'Missing department or name, row skipped.' })
      return
    }
    const calcRaw = clean(r.calc_type).toLowerCase()
    const calc_type = CALC_ALIASES[calcRaw]
    if (!calc_type) {
      errors.push({ row, message: `Unknown calc_type "${calcRaw}". Use fixed, qty_rate or people.` })
      return
    }
    const vatRaw = clean(r.vat_rate).replace('%', '')
    let vat = calc_type === 'people' ? 0 : 20
    if (vatRaw !== '') {
      const n = Number(vatRaw)
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        errors.push({ row, message: `vat_rate "${vatRaw}" isn't a percentage.` })
        return
      }
      vat = n
    }
    lines.push({
      department,
      name,
      code: orNull(clean(r.code)),
      calc_type,
      unit: orNull(clean(r.unit)),
      default_vat_rate: vat,
      cashflow_phase: orNull(clean(r.cashflow_phase)),
      notes: orNull(clean(r.notes)),
      sort_order: lines.length,
    })
  })
  return { lines, errors }
}

export const lineKey = (l: { code: string | null; department: string; name: string }) =>
  l.code ? `code:${l.code.toLowerCase()}` : `dn:${l.department.toLowerCase()}|${l.name.toLowerCase()}`

const COMPARED = ['department', 'name', 'calc_type', 'unit', 'default_vat_rate', 'cashflow_phase', 'notes', 'sort_order'] as const

export interface MasterDiff {
  added: ParsedLine[]
  changed: { existing: MasterLine; next: ParsedLine; fields: string[] }[]
  unchanged: MasterLine[]
  /** Active lines missing from the CSV. Archived on Replace, kept on Merge. */
  missing: MasterLine[]
}

/** Match incoming lines to existing ones by code, falling back to department + name. */
export function diffMaster(existing: MasterLine[], incoming: ParsedLine[]): MasterDiff {
  const byCode = new Map<string, MasterLine>()
  const byDn = new Map<string, MasterLine>()
  for (const e of existing) {
    if (e.code) byCode.set(lineKey(e), e)
    byDn.set(lineKey({ ...e, code: null }), e)
  }
  const matched = new Set<string>()
  const diff: MasterDiff = { added: [], changed: [], unchanged: [], missing: [] }
  for (const next of incoming) {
    const hit = (next.code && byCode.get(lineKey(next))) || byDn.get(lineKey({ ...next, code: null }))
    if (!hit || matched.has(hit.id)) {
      diff.added.push(next)
      continue
    }
    matched.add(hit.id)
    const fields: string[] = COMPARED.filter((f) => (hit[f] ?? null) !== (next[f] ?? null))
    if (!hit.active) fields.push('active')
    if (next.code !== hit.code) fields.push('code')
    if (fields.length) diff.changed.push({ existing: hit, next, fields })
    else diff.unchanged.push(hit)
  }
  diff.missing = existing.filter((e) => e.active && !matched.has(e.id))
  return diff
}

export function toCsv(lines: Pick<MasterLine, 'department' | 'name' | 'code' | 'calc_type' | 'unit' | 'default_vat_rate' | 'cashflow_phase' | 'notes'>[]): string {
  return Papa.unparse({
    fields: [...CSV_COLUMNS],
    data: lines.map((l) => [l.department, l.name, l.code ?? '', l.calc_type, l.unit ?? '', l.default_vat_rate, l.cashflow_phase ?? '', l.notes ?? '']),
  })
}

export const TEMPLATE_CSV = toCsv([
  { department: 'Creative Team', name: 'Director fee', code: 'CRE-01', calc_type: 'people', unit: 'week', default_vat_rate: 0, cashflow_phase: 'rehearsals', notes: '' },
  { department: 'Cast', name: 'Actors', code: 'CAST-01', calc_type: 'people', unit: 'week', default_vat_rate: 0, cashflow_phase: 'run', notes: 'Weekly rate × weeks + on-costs' },
  { department: 'Set', name: 'Set build', code: 'SET-01', calc_type: 'fixed', unit: '', default_vat_rate: 20, cashflow_phase: 'production', notes: '' },
  { department: 'Marketing', name: 'Print – flyers', code: 'MKT-01', calc_type: 'qty_rate', unit: 'thousand', default_vat_rate: 20, cashflow_phase: 'pre-production', notes: '' },
])
