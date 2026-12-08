-- Theatre Budget: phase 1 schema.
-- All tables are prefixed tb_ because they share a Supabase project with other apps.
-- Money is stored in integer pence. Percentages are stored as plain numbers (12.07 = 12.07%).

create table public.tb_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  holiday_pct numeric not null default 12.07,
  employer_ni_pct numeric not null default 15,
  ni_weekly_threshold_pence bigint not null default 9600,
  pension_pct numeric not null default 3,
  per_diem_pence bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table public.tb_master_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code text,
  department text not null,
  name text not null,
  calc_type text not null default 'fixed' check (calc_type in ('fixed', 'qty_rate', 'people')),
  unit text,
  default_vat_rate numeric not null default 20,
  cashflow_phase text,
  notes text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tb_master_lines_user_idx on public.tb_master_lines (user_id, sort_order);

create table public.tb_shows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  scale text,
  venue text,
  vat_registered boolean not null default true,
  prep_start date,
  rehearsal_start date,
  first_preview date,
  press_night date,
  closing date,
  contingency_pct numeric not null default 10,
  status text not null default 'active' check (status in ('active', 'archived')),
  current_version_id uuid,
  created_at timestamptz not null default now()
);
create index tb_shows_user_idx on public.tb_shows (user_id);

create table public.tb_budget_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_id uuid not null references public.tb_shows (id) on delete cascade,
  name text not null default 'Budget',
  created_at timestamptz not null default now()
);
create index tb_budget_versions_show_idx on public.tb_budget_versions (show_id);
create index tb_budget_versions_user_idx on public.tb_budget_versions (user_id);

alter table public.tb_shows
  add constraint tb_shows_current_version_fk
  foreign key (current_version_id) references public.tb_budget_versions (id) on delete set null;
create index tb_shows_current_version_idx on public.tb_shows (current_version_id);

create table public.tb_budget_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version_id uuid not null references public.tb_budget_versions (id) on delete cascade,
  master_line_id uuid references public.tb_master_lines (id) on delete set null,
  department text not null,
  name text not null,
  sort_order integer not null default 0,
  calc_type text not null default 'fixed' check (calc_type in ('fixed', 'qty_rate', 'people')),
  unit text,
  decision text not null default 'pending' check (decision in ('pending', 'include', 'skip', 'later')),
  qty numeric not null default 1,
  unit_rate_pence bigint not null default 0,
  weeks numeric not null default 1,
  holiday boolean not null default true,
  employer_ni boolean not null default true,
  pension boolean not null default true,
  per_diem_pence bigint not null default 0,
  per_diem_days numeric not null default 0,
  vat_rate numeric not null default 20,
  cashflow_phase text,
  notes text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tb_budget_lines_version_idx on public.tb_budget_lines (version_id, sort_order);
create index tb_budget_lines_master_idx on public.tb_budget_lines (master_line_id);
create index tb_budget_lines_user_idx on public.tb_budget_lines (user_id);

create table public.tb_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_id uuid not null references public.tb_shows (id) on delete cascade,
  budget_line_id uuid references public.tb_budget_lines (id) on delete set null,
  spent_on date not null default current_date,
  supplier text,
  net_pence bigint not null,
  vat_pence bigint not null default 0,
  gross_pence bigint not null,
  status text not null default 'paid' check (status in ('committed', 'paid')),
  note text,
  created_at timestamptz not null default now()
);
create index tb_expenses_show_idx on public.tb_expenses (show_id);
create index tb_expenses_line_idx on public.tb_expenses (budget_line_id);
create index tb_expenses_user_idx on public.tb_expenses (user_id);

-- Row Level Security: every row belongs to the signed-in user.
do $$
declare t text;
begin
  foreach t in array array['tb_settings', 'tb_master_lines', 'tb_shows', 'tb_budget_versions', 'tb_budget_lines', 'tb_expenses']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner', t
    );
  end loop;
end $$;
