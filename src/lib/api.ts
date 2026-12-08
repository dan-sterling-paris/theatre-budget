import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { parseCompany, planCompanySync, type CompanyPlan } from '../company/company'
import type { MasterDiff, ParsedLine } from '../csv/masterList'
import { weeksBetween } from './dates'
import { supabase } from './supabase'
import { DEFAULT_SETTINGS, type BudgetLine, type Expense, type MasterLine, type Settings, type Show } from './types'

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

// ---------- queries ----------

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async (): Promise<Omit<Settings, 'user_id'>> => {
      const row = must(await supabase.from('tb_settings').select('*').maybeSingle())
      return row ?? DEFAULT_SETTINGS
    },
  })
}

export function useMaster() {
  return useQuery({
    queryKey: ['master'],
    queryFn: async () => must(await supabase.from('tb_master_lines').select('*').order('sort_order')) as MasterLine[],
  })
}

export function useShows() {
  return useQuery({
    queryKey: ['shows'],
    queryFn: async () => must(await supabase.from('tb_shows').select('*').order('created_at', { ascending: false })) as Show[],
  })
}

export function useShow(id: string | undefined) {
  return useQuery({
    queryKey: ['show', id],
    enabled: !!id,
    queryFn: async () => must(await supabase.from('tb_shows').select('*').eq('id', id!).single()) as Show,
  })
}

export function useLines(versionId: string | null | undefined) {
  return useQuery({
    queryKey: ['lines', versionId],
    enabled: !!versionId,
    queryFn: async () =>
      must(await supabase.from('tb_budget_lines').select('*').eq('version_id', versionId!).order('sort_order').order('created_at')) as BudgetLine[],
  })
}

export function useExpenses(showId: string | undefined) {
  return useQuery({
    queryKey: ['expenses', showId],
    enabled: !!showId,
    queryFn: async () =>
      must(await supabase.from('tb_expenses').select('*').eq('show_id', showId!).order('spent_on', { ascending: false }).order('created_at', { ascending: false })) as Expense[],
  })
}

// ---------- line construction ----------

type NewLine = Omit<BudgetLine, 'id' | 'decided_at'>

function defaultWeeks(show: Pick<Show, 'rehearsal_start' | 'closing'>) {
  return weeksBetween(show.rehearsal_start, show.closing) ?? 1
}

export function lineFromMaster(m: MasterLine, versionId: string, show: Show, s: Omit<Settings, 'user_id'>): NewLine {
  return {
    version_id: versionId,
    master_line_id: m.id,
    department: m.department,
    name: m.name,
    sort_order: m.sort_order,
    calc_type: m.calc_type,
    unit: m.unit,
    decision: 'pending',
    qty: 1,
    unit_rate_pence: 0,
    weeks: m.calc_type === 'people' ? defaultWeeks(show) : 1,
    holiday: true,
    employer_ni: true,
    pension: true,
    per_diem_pence: s.per_diem_pence,
    per_diem_days: 0,
    vat_rate: m.default_vat_rate,
    cashflow_phase: m.cashflow_phase,
    notes: m.notes,
    source: 'master',
    company_key: null,
    skipped_by_company: false,
  }
}

export function blankLine(versionId: string, show: Show, department: string, s: Omit<Settings, 'user_id'>): NewLine {
  return {
    version_id: versionId, master_line_id: null, department, name: '', sort_order: 100000,
    calc_type: 'fixed', unit: null, decision: 'include', qty: 1, unit_rate_pence: 0, weeks: defaultWeeks(show),
    holiday: true, employer_ni: true, pension: true, per_diem_pence: s.per_diem_pence, per_diem_days: 0,
    vat_rate: 20, cashflow_phase: null, notes: null, source: 'custom', company_key: null, skipped_by_company: false,
  }
}

// ---------- company list ----------

export function companyPlanFor(text: string, lines: BudgetLine[]): CompanyPlan {
  return planCompanySync(parseCompany(text), lines)
}

async function applyCompanyPlan(plan: CompanyPlan, versionId: string, show: Show, s: Omit<Settings, 'user_id'>) {
  if (plan.insert.length) {
    must(
      await supabase.from('tb_budget_lines').insert(
        plan.insert.map(({ member, sort_order }) => ({
          ...blankLine(versionId, show, member.department, s),
          name: member.label,
          sort_order,
          calc_type: 'people',
          vat_rate: 0,
          decision: 'pending',
          source: 'company',
          company_key: member.key,
        })),
      ),
    )
  }
  for (const u of plan.update) {
    must(await supabase.from('tb_budget_lines').update({ department: u.department, name: u.name, sort_order: u.sort_order }).eq('id', u.id))
  }
  if (plan.remove.length) {
    must(await supabase.from('tb_budget_lines').delete().in('id', plan.remove.map((l) => l.id)))
  }
  if (plan.skip.length) {
    must(
      await supabase
        .from('tb_budget_lines')
        .update({ decision: 'skip', skipped_by_company: true, decided_at: new Date().toISOString() })
        .in('id', plan.skip.map((l) => l.id)),
    )
  }
  if (plan.unskip.length) {
    must(
      await supabase
        .from('tb_budget_lines')
        .update({ decision: 'pending', skipped_by_company: false, decided_at: null })
        .in('id', plan.unskip.map((l) => l.id)),
    )
  }
}

export function useSaveCompany() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ show, text, settings }: { show: Show; text: string; settings: Omit<Settings, 'user_id'> }) => {
      const versionId = show.current_version_id!
      const lines = must(await supabase.from('tb_budget_lines').select('*').eq('version_id', versionId)) as BudgetLine[]
      await applyCompanyPlan(companyPlanFor(text, lines), versionId, show, settings)
      must(await supabase.from('tb_shows').update({ company_text: text }).eq('id', show.id))
    },
    onSuccess: (_d, { show }) => {
      qc.invalidateQueries({ queryKey: ['lines', show.current_version_id] })
      qc.invalidateQueries({ queryKey: ['show', show.id] })
    },
  })
}

// ---------- shows ----------

export type ShowInput = Pick<
  Show,
  'title' | 'scale' | 'venue' | 'vat_registered' | 'rehearsal_start' | 'first_preview' | 'press_night' | 'closing' | 'contingency_pct' | 'company_text'
>

export function useCreateShow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ input, master, settings }: { input: ShowInput; master: MasterLine[]; settings: Omit<Settings, 'user_id'> }) => {
      const show = must(await supabase.from('tb_shows').insert(input).select().single()) as Show
      const version = must(await supabase.from('tb_budget_versions').insert({ show_id: show.id, name: 'Budget' }).select().single()) as { id: string }
      must(await supabase.from('tb_shows').update({ current_version_id: version.id }).eq('id', show.id))
      const full = { ...show, current_version_id: version.id }
      const active = master.filter((m) => m.active)
      if (active.length) {
        must(await supabase.from('tb_budget_lines').insert(active.map((m) => lineFromMaster(m, version.id, full, settings))))
      }
      if (input.company_text.trim()) {
        const lines = must(await supabase.from('tb_budget_lines').select('*').eq('version_id', version.id)) as BudgetLine[]
        await applyCompanyPlan(companyPlanFor(input.company_text, lines), version.id, full, settings)
      }
      return full
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shows'] }),
  })
}

export function useUpdateShow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Show> }) =>
      must(await supabase.from('tb_shows').update(patch).eq('id', id).select().single()) as Show,
    onSuccess: (show) => {
      qc.setQueryData(['show', show.id], show)
      qc.invalidateQueries({ queryKey: ['shows'] })
    },
  })
}

export function useDeleteShow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => must(await supabase.from('tb_shows').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shows'] }),
  })
}

/** Master lines that this show's budget doesn't have yet. */
export function missingMasterLines(master: MasterLine[], lines: BudgetLine[]) {
  const have = new Set(lines.map((l) => l.master_line_id).filter(Boolean))
  return master.filter((m) => m.active && !have.has(m.id))
}

export function useAddMasterLines() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ show, add, settings }: { show: Show; add: MasterLine[]; settings: Omit<Settings, 'user_id'> }) =>
      must(await supabase.from('tb_budget_lines').insert(add.map((m) => lineFromMaster(m, show.current_version_id!, show, settings)))),
    onSuccess: (_d, { show }) => qc.invalidateQueries({ queryKey: ['lines', show.current_version_id] }),
  })
}

// ---------- lines ----------

export function useUpdateLine(versionId: string | null | undefined) {
  const qc = useQueryClient()
  const key = ['lines', versionId]
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<BudgetLine> }) =>
      must(await supabase.from('tb_budget_lines').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)),
    // Optimistic, so swiping never waits on the network.
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<BudgetLine[]>(key)
      qc.setQueryData<BudgetLine[]>(key, (old) => old?.map((l) => (l.id === id ? { ...l, ...patch } : l)))
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

export function useInsertLine(versionId: string | null | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (line: Omit<BudgetLine, 'id' | 'decided_at'>) =>
      must(await supabase.from('tb_budget_lines').insert(line).select().single()) as BudgetLine,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['lines', versionId] }),
  })
}

export function useDeleteLine(versionId: string | null | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => must(await supabase.from('tb_budget_lines').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['lines', versionId] }),
  })
}

// ---------- expenses ----------

export function useAddExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (e: Omit<Expense, 'id' | 'created_at'>) => must(await supabase.from('tb_expenses').insert(e).select().single()) as Expense,
    onSuccess: (e) => qc.invalidateQueries({ queryKey: ['expenses', e.show_id] }),
  })
}

export function useDeleteExpense(showId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => must(await supabase.from('tb_expenses').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expenses', showId] }),
  })
}

// ---------- master list import ----------

export function useImportMaster() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ diff, mode }: { diff: MasterDiff; mode: 'merge' | 'replace' }) => {
      const now = new Date().toISOString()
      const row = (l: ParsedLine) => ({ ...l, active: true, updated_at: now })
      if (diff.added.length) must(await supabase.from('tb_master_lines').insert(diff.added.map(row)))
      for (const c of diff.changed) must(await supabase.from('tb_master_lines').update(row(c.next)).eq('id', c.existing.id))
      if (mode === 'replace' && diff.missing.length) {
        must(await supabase.from('tb_master_lines').update({ active: false, updated_at: now }).in('id', diff.missing.map((m) => m.id)))
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master'] }),
  })
}

export function useSetMasterActive() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) =>
      must(await supabase.from('tb_master_lines').update({ active, updated_at: new Date().toISOString() }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master'] }),
  })
}

// ---------- settings ----------

export function useSaveSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (s: Omit<Settings, 'user_id'>) =>
      must(await supabase.from('tb_settings').upsert({ ...s, updated_at: new Date().toISOString() }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  })
}
