-- Columns from the first app version, unused since the pre-production/running layout.
-- calc_type and v2 stay for now: the previous app version still sends them until every
-- installed copy has updated. They are harmless (defaults, no logic reads them).
alter table public.tb_budget_lines
  drop column if exists qty,
  drop column if exists unit_rate_pence,
  drop column if exists weeks,
  drop column if exists unit,
  drop column if exists per_diem_pence,
  drop column if exists per_diem_days,
  drop column if exists cashflow_phase;

alter table public.tb_master_lines
  drop column if exists unit,
  drop column if exists cashflow_phase,
  drop column if exists code;
