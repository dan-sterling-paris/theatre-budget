export type Decision = 'pending' | 'include' | 'skip' | 'later'

export interface Settings {
  user_id: string
  holiday_pct: number
  employer_ni_pct: number
  ni_weekly_threshold_pence: number
  pension_pct: number
  per_diem_pence: number
  /** Theatre Tax Relief: non-touring rate, touring rate, cap on UK core as % of total core. */
  ttr_rate_pct: number
  ttr_touring_rate_pct: number
  ttr_cap_pct: number
}

export interface MasterLine {
  id: string
  department: string
  name: string
  wages: boolean
  /** Counts as TTR core expenditure by default. */
  ttr: boolean
  default_vat_rate: number
  notes: string | null
  sort_order: number
  active: boolean
}

export interface PerfPattern {
  /** Weekdays with an evening show, 0 = Sunday … 6 = Saturday. */
  eve: number[]
  mat: number[]
  eve_time: string
  mat_time: string
}

export type DealType = 'split' | 'hire' | 'guarantee'

export interface Show {
  id: string
  title: string
  scale: string | null
  venue: string | null
  vat_registered: boolean
  /** Timeline: start date, then rehearsal → tech/previews → run blocks in weeks. */
  rehearsal_start: string | null
  rehearsal_weeks: number
  tech_weeks: number
  run_weeks: number
  first_perf: string | null
  /** 'closing': the timeline is worked back from the closing date. */
  timeline_anchor: 'start' | 'closing'
  /** Derived from the timeline and stored for lists. */
  first_preview: string | null
  closing: string | null
  contingency_pct: number
  /** Weeks of running costs held in the capitalisation. */
  reserve_weeks: number
  status: 'active' | 'archived'
  current_version_id: string | null
  company_text: string
  // income
  capacity: number
  avg_ticket_pence: number
  sold_pct: number
  ticket_vat: boolean
  booking_fee_pct: number
  perf_pattern: PerfPattern
  deal_type: DealType
  venue_pct: number
  venue_min_pence: number
  producer_guarantee_pence: number
  guarantee_fee_pence: number
  guarantee_per: 'week' | 'run'
  coprod_share_pct: number
  // Theatre Tax Relief
  ttr_enabled: boolean
  ttr_touring: boolean
  /** The credit reduces the amount to recoup. */
  ttr_in_recoup: boolean
  created_at: string
}

export interface BudgetLine {
  id: string
  version_id: string
  master_line_id: string | null
  department: string
  name: string
  sort_order: number
  decision: Decision
  /** Pre-production: No × Rate × X (one-off). */
  pre_qty: number
  pre_rate_pence: number
  /** null = rehearsal weeks for wages lines, 1 otherwise. */
  pre_x: number | null
  /** Weekly running: No × Rate × X per week. */
  run_qty: number
  run_rate_pence: number
  run_x: number
  /** Wages lines add holiday pay, employer's NI and pension. */
  wages: boolean
  holiday: boolean
  employer_ni: boolean
  pension: boolean
  vat_rate: number
  /** Pre-production cost counts as TTR core expenditure. */
  ttr: boolean
  /** Share of the line spent in the UK. */
  ttr_uk_pct: number
  notes: string | null
  decided_at: string | null
  source: 'master' | 'company' | 'custom'
  company_key: string | null
  skipped_by_company: boolean
}

export interface Expense {
  id: string
  show_id: string
  budget_line_id: string | null
  spent_on: string
  supplier: string | null
  net_pence: number
  vat_pence: number
  gross_pence: number
  status: 'committed' | 'paid'
  note: string | null
  created_at: string
}

export interface Performance {
  id: string
  show_id: string
  perf_date: string
  kind: 'eve' | 'mat'
  capacity: number | null
  sold: number
  comps: number
  gross_pence: number
  entered: boolean
}

export interface IncomeLine {
  id: string
  show_id: string
  name: string
  amount_pence: number
  received: boolean
  sort_order: number
}

export interface Royalty {
  id: string
  show_id: string
  name: string
  pct: number
  base: 'gbor' | 'nbor'
  sort_order: number
}

export const DEFAULT_SETTINGS: Omit<Settings, 'user_id'> = {
  holiday_pct: 12.07,
  employer_ni_pct: 15,
  ni_weekly_threshold_pence: 9600,
  pension_pct: 3,
  per_diem_pence: 0,
  ttr_rate_pct: 40,
  ttr_touring_rate_pct: 45,
  ttr_cap_pct: 80,
}

export const DEFAULT_PATTERN: PerfPattern = { eve: [1, 2, 3, 4, 5, 6], mat: [4, 6], eve_time: '19:30', mat_time: '14:30' }

export interface ShareSections {
  summary: boolean
  detail: boolean
  income: boolean
  ttr: boolean
  boxoffice: boolean
  spend: boolean
}

export interface ShareLink {
  id: string
  show_id: string
  token: string
  label: string
  sections: ShareSections
  hide_names: boolean
  revoked_at: string | null
  last_viewed_at: string | null
  created_at: string
}
