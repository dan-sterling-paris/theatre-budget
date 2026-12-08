export type CalcType = 'fixed' | 'qty_rate' | 'people'
export type Decision = 'pending' | 'include' | 'skip' | 'later'

export interface Settings {
  user_id: string
  holiday_pct: number
  employer_ni_pct: number
  ni_weekly_threshold_pence: number
  pension_pct: number
  per_diem_pence: number
}

export interface MasterLine {
  id: string
  code: string | null
  department: string
  name: string
  calc_type: CalcType
  unit: string | null
  default_vat_rate: number
  cashflow_phase: string | null
  notes: string | null
  sort_order: number
  active: boolean
}

export interface Show {
  id: string
  title: string
  scale: string | null
  venue: string | null
  vat_registered: boolean
  prep_start: string | null
  rehearsal_start: string | null
  first_preview: string | null
  press_night: string | null
  closing: string | null
  contingency_pct: number
  status: 'active' | 'archived'
  current_version_id: string | null
  company_text: string
  created_at: string
}

export interface BudgetLine {
  id: string
  version_id: string
  master_line_id: string | null
  department: string
  name: string
  sort_order: number
  calc_type: CalcType
  unit: string | null
  decision: Decision
  qty: number
  unit_rate_pence: number
  weeks: number
  holiday: boolean
  employer_ni: boolean
  pension: boolean
  per_diem_pence: number
  per_diem_days: number
  vat_rate: number
  cashflow_phase: string | null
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

export const DEFAULT_SETTINGS: Omit<Settings, 'user_id'> = {
  holiday_pct: 12.07,
  employer_ni_pct: 15,
  ni_weekly_threshold_pence: 9600,
  pension_pct: 3,
  per_diem_pence: 0,
}
