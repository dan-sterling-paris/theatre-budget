import type { BudgetLine } from '../lib/types'

export const SHOW = { rehearsal_start: '2027-01-04', rehearsal_weeks: 4, tech_weeks: 1, run_weeks: 3, first_perf: null, vat_registered: true, contingency_pct: 10, reserve_weeks: 2 }

export const line = (over: Partial<BudgetLine>): BudgetLine => ({
  id: 'l1', version_id: 'v', master_line_id: null, department: 'Set', name: 'Build', sort_order: 0, decision: 'include',
  pre_qty: 1, pre_rate_pence: 0, pre_x: 1, run_qty: 1, run_rate_pence: 0, run_x: 1, wages: false,
  holiday: true, employer_ni: true, pension: true, vat_rate: 20, ttr: true, ttr_uk_pct: 100, notes: null, decided_at: null,
  source: 'master', company_key: null, skipped_by_company: false, ...over,
})
