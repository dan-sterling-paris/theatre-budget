-- Company list: a free-text roster per show. Each person becomes their own people-cost line.
alter table public.tb_shows add column company_text text not null default '';

alter table public.tb_budget_lines
  add column source text not null default 'master' check (source in ('master', 'company', 'custom')),
  add column company_key text,
  add column skipped_by_company boolean not null default false;

create unique index tb_budget_lines_company_key_idx
  on public.tb_budget_lines (version_id, company_key) where company_key is not null;
