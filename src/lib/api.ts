import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { generatePerformances } from '../calc/income'
import { parseCompany, planCompanySync, type CompanyPlan } from '../company/company'
import { guessFollowsRehearsals, type MasterTextDiff } from '../master/masterText'
import { supabase } from './supabase'
import { timeline } from './timeline'
import {
  DEFAULT_PATTERN, DEFAULT_SETTINGS,
  type BudgetLine, type ShareLink, type ShareSections, type Expense, type IncomeLine, type MasterLine, type Performance, type Royalty, type Settings, type Show,
} from './types'

type S = Omit<Settings, 'user_id'>

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

/** Postgres numerics arrive as strings; normalise the ones we do maths on. */
const num = (v: unknown) => (v === null || v === undefined ? v : Number(v))
export function normShow(s: Show): Show {
  return {
    ...s,
    contingency_pct: Number(s.contingency_pct), rehearsal_weeks: Number(s.rehearsal_weeks), tech_weeks: Number(s.tech_weeks),
    run_weeks: Number(s.run_weeks), reserve_weeks: Number(s.reserve_weeks), sold_pct: Number(s.sold_pct),
    booking_fee_pct: Number(s.booking_fee_pct), venue_pct: Number(s.venue_pct), coprod_share_pct: Number(s.coprod_share_pct),
    capacity: Number(s.capacity), avg_ticket_pence: Number(s.avg_ticket_pence), venue_min_pence: Number(s.venue_min_pence),
    producer_guarantee_pence: Number(s.producer_guarantee_pence), guarantee_fee_pence: Number(s.guarantee_fee_pence),
    perf_pattern: s.perf_pattern ?? DEFAULT_PATTERN,
    timeline_anchor: s.timeline_anchor ?? 'start',
    ttr_enabled: s.ttr_enabled ?? true, ttr_touring: s.ttr_touring ?? false, ttr_in_recoup: s.ttr_in_recoup ?? true,
  }
}
export function normLine(l: BudgetLine): BudgetLine {
  return {
    ...l,
    sort_order: Number(l.sort_order), pre_qty: Number(l.pre_qty), pre_rate_pence: Number(l.pre_rate_pence),
    pre_x: num(l.pre_x) as number | null, run_qty: Number(l.run_qty), run_rate_pence: Number(l.run_rate_pence),
    run_x: Number(l.run_x), vat_rate: Number(l.vat_rate), ttr: l.ttr ?? true, ttr_uk_pct: Number(l.ttr_uk_pct ?? 100),
  }
}

// ---------- queries ----------

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async (): Promise<S> => {
      const row = must(await supabase.from('tb_settings').select('*').maybeSingle()) as Settings | null
      if (!row) return DEFAULT_SETTINGS
      return {
        holiday_pct: Number(row.holiday_pct), employer_ni_pct: Number(row.employer_ni_pct),
        ni_weekly_threshold_pence: Number(row.ni_weekly_threshold_pence), pension_pct: Number(row.pension_pct), per_diem_pence: Number(row.per_diem_pence),
        ttr_rate_pct: Number(row.ttr_rate_pct ?? 40), ttr_touring_rate_pct: Number(row.ttr_touring_rate_pct ?? 45), ttr_cap_pct: Number(row.ttr_cap_pct ?? 80),
      }
    },
  })
}

export function useMaster() {
  return useQuery({
    queryKey: ['master'],
    queryFn: async () =>
      (must(await supabase.from('tb_master_lines').select('*').order('sort_order')) as MasterLine[]).map((m) => ({
        ...m, sort_order: Number(m.sort_order), default_vat_rate: Number(m.default_vat_rate),
      })),
  })
}

export function useShows() {
  return useQuery({
    queryKey: ['shows'],
    queryFn: async () => (must(await supabase.from('tb_shows').select('*').order('created_at', { ascending: false })) as Show[]).map(normShow),
  })
}

export function useShow(id: string | undefined) {
  return useQuery({
    queryKey: ['show', id],
    enabled: !!id,
    queryFn: async () => normShow(must(await supabase.from('tb_shows').select('*').eq('id', id!).single()) as Show),
  })
}

export function useLines(versionId: string | null | undefined) {
  return useQuery({
    queryKey: ['lines', versionId],
    enabled: !!versionId,
    queryFn: async () =>
      (must(await supabase.from('tb_budget_lines').select('*').eq('version_id', versionId!).order('sort_order').order('created_at')) as BudgetLine[]).map(normLine),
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

export function usePerformances(showId: string | undefined) {
  return useQuery({
    queryKey: ['perfs', showId],
    enabled: !!showId,
    queryFn: async () =>
      (must(await supabase.from('tb_performances').select('*').eq('show_id', showId!).order('perf_date').order('kind', { ascending: false })) as Performance[]).map((p) => ({
        ...p, gross_pence: Number(p.gross_pence),
      })),
  })
}

export function useIncomeLines(showId: string | undefined) {
  return useQuery({
    queryKey: ['income', showId],
    enabled: !!showId,
    queryFn: async () =>
      (must(await supabase.from('tb_income_lines').select('*').eq('show_id', showId!).order('sort_order')) as IncomeLine[]).map((l) => ({ ...l, amount_pence: Number(l.amount_pence) })),
  })
}

export function useRoyalties(showId: string | undefined) {
  return useQuery({
    queryKey: ['royalties', showId],
    enabled: !!showId,
    queryFn: async () => (must(await supabase.from('tb_royalties').select('*').eq('show_id', showId!).order('sort_order')) as Royalty[]).map((r) => ({ ...r, pct: Number(r.pct) })),
  })
}

// ---------- line construction ----------

export type NewLine = Omit<BudgetLine, 'id' | 'decided_at'>

export function blankLine(versionId: string, department: string): NewLine {
  return {
    version_id: versionId, master_line_id: null, department, name: '', sort_order: 100000, decision: 'include',
    pre_qty: 1, pre_rate_pence: 0, pre_x: 1, run_qty: 1, run_rate_pence: 0, run_x: 1, wages: false,
    holiday: true, employer_ni: true, pension: true, vat_rate: 20, ttr: true, ttr_uk_pct: 100, notes: null,
    source: 'custom', company_key: null, skipped_by_company: false,
  }
}

export function lineFromMaster(m: MasterLine, versionId: string): NewLine {
  return {
    ...blankLine(versionId, m.department),
    master_line_id: m.id, name: m.name, sort_order: m.sort_order, decision: 'pending',
    wages: m.wages, ttr: m.ttr ?? true, vat_rate: m.default_vat_rate, notes: m.notes, source: 'master',
    // Wages and per-week rehearsal costs follow the rehearsal weeks; one-off costs are × 1.
    pre_x: m.wages || guessFollowsRehearsals(m.name) ? null : 1,
  }
}

// ---------- company list ----------

export function companyPlanFor(text: string, lines: BudgetLine[]): CompanyPlan {
  return planCompanySync(parseCompany(text), lines)
}

async function applyCompanyPlan(plan: CompanyPlan, versionId: string) {
  if (plan.insert.length) {
    must(
      await supabase.from('tb_budget_lines').insert(
        plan.insert.map(({ member, sort_order }) => ({
          ...blankLine(versionId, member.department),
          name: member.label, sort_order, wages: true, pre_x: null, vat_rate: 0, decision: 'pending', source: 'company', company_key: member.key,
        })),
      ),
    )
  }
  for (const u of plan.update) {
    must(await supabase.from('tb_budget_lines').update({ department: u.department, name: u.name, sort_order: u.sort_order }).eq('id', u.id))
  }
  if (plan.remove.length) must(await supabase.from('tb_budget_lines').delete().in('id', plan.remove.map((l) => l.id)))
  if (plan.skip.length) {
    must(await supabase.from('tb_budget_lines').update({ decision: 'skip', skipped_by_company: true, decided_at: new Date().toISOString() }).in('id', plan.skip.map((l) => l.id)))
  }
  if (plan.unskip.length) {
    must(await supabase.from('tb_budget_lines').update({ decision: 'pending', skipped_by_company: false, decided_at: null }).in('id', plan.unskip.map((l) => l.id)))
  }
}

async function versionLines(versionId: string) {
  return (must(await supabase.from('tb_budget_lines').select('*').eq('version_id', versionId)) as BudgetLine[]).map(normLine)
}

export function useSaveCompany() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ show, text }: { show: Show; text: string }) => {
      const versionId = show.current_version_id!
      await applyCompanyPlan(companyPlanFor(text, await versionLines(versionId)), versionId)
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
  | 'title' | 'scale' | 'venue' | 'vat_registered' | 'rehearsal_start' | 'rehearsal_weeks' | 'tech_weeks' | 'run_weeks'
  | 'timeline_anchor' | 'closing' | 'contingency_pct' | 'company_text'
>

/** Store the derived dates too, so lists (and the previous app version) can show them. */
export function withDerivedDates<T extends Partial<Show>>(patch: T, current?: Show): T & Pick<Show, 'first_preview' | 'closing' | 'rehearsal_start'> {
  const merged = { ...current, ...patch } as Show
  const t = timeline(merged)
  return { ...patch, rehearsal_start: t.start, first_preview: t.firstPerf, closing: t.closing }
}

export function useCreateShow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ input, master }: { input: ShowInput; master: MasterLine[] }) => {
      const show = normShow(must(await supabase.from('tb_shows').insert(withDerivedDates({ ...input, ticket_vat: input.vat_registered, ttr_touring: input.scale === 'Touring' })).select().single()) as Show)
      const version = must(await supabase.from('tb_budget_versions').insert({ show_id: show.id, name: 'Budget' }).select().single()) as { id: string }
      must(await supabase.from('tb_shows').update({ current_version_id: version.id }).eq('id', show.id))
      const active = master.filter((m) => m.active)
      if (active.length) must(await supabase.from('tb_budget_lines').insert(active.map((m) => lineFromMaster(m, version.id))))
      if (input.company_text.trim()) await applyCompanyPlan(companyPlanFor(input.company_text, await versionLines(version.id)), version.id)
      return { ...show, current_version_id: version.id }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shows'] }),
  })
}

export function useUpdateShow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ show, patch }: { show: Show; patch: Partial<Show> }) => {
      const updated = normShow(must(await supabase.from('tb_shows').update(withDerivedDates(patch, show)).eq('id', show.id).select().single()) as Show)
      // A timeline change moves the performances (entered ones are kept).
      const before = timeline(show)
      const after = timeline(updated)
      if (before.firstPerf !== after.firstPerf || before.closing !== after.closing) {
        const perfs = must(await supabase.from('tb_performances').select('*').eq('show_id', show.id)) as Performance[]
        if (perfs.length) await regeneratePerformances(updated, perfs)
      }
      return updated
    },
    onSuccess: (show) => {
      qc.setQueryData(['show', show.id], show)
      qc.invalidateQueries({ queryKey: ['shows'] })
      qc.invalidateQueries({ queryKey: ['perfs', show.id] })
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
    mutationFn: async ({ show, add }: { show: Show; add: MasterLine[] }) =>
      must(await supabase.from('tb_budget_lines').insert(add.map((m) => lineFromMaster(m, show.current_version_id!)))),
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

/** Put lines back into the deck as cards to decide again. */
export function useRestoreLines(versionId: string | null | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) =>
      must(await supabase.from('tb_budget_lines').update({ decision: 'pending', skipped_by_company: false, decided_at: null, updated_at: new Date().toISOString() }).in('id', ids)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['lines', versionId] }),
  })
}

export function useInsertLine(versionId: string | null | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (line: NewLine) => normLine(must(await supabase.from('tb_budget_lines').insert(line).select().single()) as BudgetLine),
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

// ---------- income ----------

export type IncomePatch = Pick<
  Show,
  | 'capacity' | 'avg_ticket_pence' | 'sold_pct' | 'ticket_vat' | 'booking_fee_pct' | 'perf_pattern' | 'first_perf'
  | 'deal_type' | 'venue_pct' | 'venue_min_pence' | 'producer_guarantee_pence' | 'guarantee_fee_pence' | 'guarantee_per' | 'coprod_share_pct'
>

/** Rebuild the performance list from the pattern, keeping any already entered. */
async function regeneratePerformances(show: Show, existing: Performance[]) {
  const t = timeline(show)
  const planned = generatePerformances(show.perf_pattern, t.firstPerf, t.closing)
  const entered = existing.filter((p) => p.entered)
  const key = (p: { perf_date: string; kind: string }) => `${p.perf_date}|${p.kind}`
  const keep = new Set(entered.map(key))
  const stale = existing.filter((p) => !p.entered)
  if (stale.length) must(await supabase.from('tb_performances').delete().in('id', stale.map((p) => p.id)))
  const add = planned.filter((p) => !keep.has(key(p))).map((p) => ({ ...p, show_id: show.id }))
  if (add.length) must(await supabase.from('tb_performances').insert(add))
}

export function useSaveIncome() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      show, patch, royalties, income, performances,
    }: {
      show: Show
      patch: IncomePatch
      royalties: Pick<Royalty, 'name' | 'pct' | 'base'>[]
      income: Pick<IncomeLine, 'name' | 'amount_pence' | 'received'>[]
      performances: Performance[]
    }) => {
      const updated = normShow(must(await supabase.from('tb_shows').update(withDerivedDates(patch, show)).eq('id', show.id).select().single()) as Show)
      must(await supabase.from('tb_royalties').delete().eq('show_id', show.id))
      const r = royalties.filter((x) => x.name.trim())
      if (r.length) must(await supabase.from('tb_royalties').insert(r.map((x, i) => ({ ...x, name: x.name.trim(), show_id: show.id, sort_order: i }))))
      must(await supabase.from('tb_income_lines').delete().eq('show_id', show.id))
      const inc = income.filter((x) => x.name.trim())
      if (inc.length) must(await supabase.from('tb_income_lines').insert(inc.map((x, i) => ({ ...x, name: x.name.trim(), show_id: show.id, sort_order: i }))))
      await regeneratePerformances(updated, performances)
      return updated
    },
    onSuccess: (show) => {
      qc.setQueryData(['show', show.id], show)
      for (const k of ['royalties', 'income', 'perfs']) qc.invalidateQueries({ queryKey: [k, show.id] })
    },
  })
}

export function useUpdatePerformance(showId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Performance> }) => must(await supabase.from('tb_performances').update(patch).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['perfs', showId] }),
  })
}

export function useAddPerformance(showId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: Pick<Performance, 'perf_date' | 'kind'>) => must(await supabase.from('tb_performances').insert({ ...p, show_id: showId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['perfs', showId] }),
  })
}

export function useDeletePerformance(showId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => must(await supabase.from('tb_performances').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['perfs', showId] }),
  })
}

export function useToggleIncomeReceived(showId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, received }: { id: string; received: boolean }) => must(await supabase.from('tb_income_lines').update({ received }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['income', showId] }),
  })
}

// ---------- master list ----------

export function useSaveMasterText() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (diff: MasterTextDiff) => {
      const now = new Date().toISOString()
      if (diff.added.length) must(await supabase.from('tb_master_lines').insert(diff.added.map((l) => ({ ...l, active: true, updated_at: now }))))
      for (const { existing, next } of diff.kept) {
        if (existing.sort_order === next.sort_order && existing.active && existing.department === next.department && existing.name === next.name) continue
        must(await supabase.from('tb_master_lines').update({ sort_order: next.sort_order, department: next.department, name: next.name, active: true, updated_at: now }).eq('id', existing.id))
      }
      if (diff.removed.length) must(await supabase.from('tb_master_lines').update({ active: false, updated_at: now }).in('id', diff.removed.map((m) => m.id)))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master'] }),
  })
}

export function useSetMasterTtr() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ttr }: { id: string; ttr: boolean }) =>
      must(await supabase.from('tb_master_lines').update({ ttr, updated_at: new Date().toISOString() }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master'] }),
  })
}

export function useSetMasterWages() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, wages }: { id: string; wages: boolean }) =>
      must(await supabase.from('tb_master_lines').update({ wages, default_vat_rate: wages ? 0 : 20, updated_at: new Date().toISOString() }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master'] }),
  })
}

// ---------- settings ----------

export function useSaveSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (s: S) => must(await supabase.from('tb_settings').upsert({ ...s, updated_at: new Date().toISOString() }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  })
}

// ---------- share links ----------

export function useShareLinks(showId: string | undefined) {
  return useQuery({
    queryKey: ['shares', showId],
    enabled: !!showId,
    queryFn: async () => must(await supabase.from('tb_share_links').select('*').eq('show_id', showId!).order('created_at', { ascending: false })) as ShareLink[],
  })
}

export function useCreateShareLink(showId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (l: { token: string; label: string; sections: ShareSections; hide_names: boolean }) =>
      must(await supabase.from('tb_share_links').insert({ ...l, show_id: showId }).select().single()) as ShareLink,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shares', showId] }),
  })
}

export function useRevokeShareLink(showId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => must(await supabase.from('tb_share_links').update({ revoked_at: new Date().toISOString() }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shares', showId] }),
  })
}

/** Public: anyone with the token. Returns null if the link is unknown or turned off. */
export async function fetchSharedBudget(token: string): Promise<unknown> {
  return must(await supabase.rpc('tb_shared_budget', { p_token: token }))
}
