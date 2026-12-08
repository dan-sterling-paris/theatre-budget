-- Round 2: pre-production + weekly running budget, timeline, income.
-- Additive: the previous app version (still live until this branch is merged) keeps working,
-- and triggers keep the new columns in step with anything it writes. A later migration drops
-- the old columns once the new version is deployed.

-- ---------- shows: timeline + income ----------
alter table public.tb_shows
  add column rehearsal_weeks numeric not null default 4,
  add column tech_weeks numeric not null default 1,
  add column run_weeks numeric not null default 3,
  add column first_perf date,
  add column reserve_weeks numeric not null default 2,
  add column capacity integer not null default 0,
  add column avg_ticket_pence bigint not null default 0,
  add column sold_pct numeric not null default 60,
  add column ticket_vat boolean not null default true,
  add column booking_fee_pct numeric not null default 0,
  add column perf_pattern jsonb not null default '{"eve":[1,2,3,4,5,6],"mat":[4,6],"eve_time":"19:30","mat_time":"14:30"}',
  add column deal_type text not null default 'split' check (deal_type in ('split', 'hire', 'guarantee')),
  add column venue_pct numeric not null default 30,
  add column venue_min_pence bigint not null default 0,
  add column producer_guarantee_pence bigint not null default 0,
  add column guarantee_fee_pence bigint not null default 0,
  add column guarantee_per text not null default 'week' check (guarantee_per in ('week', 'run')),
  add column coprod_share_pct numeric not null default 100;

update public.tb_shows set ticket_vat = vat_registered;

create or replace function public.tb_shows_timeline_from_dates() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Only when the old app changed the dates without touching the new week columns.
  if tg_op = 'UPDATE'
     and (new.rehearsal_weeks, new.tech_weeks, new.run_weeks) is not distinct from (old.rehearsal_weeks, old.tech_weeks, old.run_weeks)
     and (new.rehearsal_start, new.first_preview, new.closing) is distinct from (old.rehearsal_start, old.first_preview, old.closing)
     or tg_op = 'INSERT' and new.first_preview is not null and new.rehearsal_start is not null then
    if new.rehearsal_start is not null and new.first_preview is not null then
      new.rehearsal_weeks := greatest(round((new.first_preview - new.rehearsal_start) / 7.0), 0);
      new.first_perf := new.first_preview;
    end if;
    if new.first_preview is not null and new.closing is not null then
      new.run_weeks := greatest(ceil((new.closing - new.first_preview + 1) / 7.0) - new.tech_weeks, 1);
    end if;
  end if;
  return new;
end $$;

create trigger tb_shows_timeline_from_dates before insert or update on public.tb_shows
  for each row execute function public.tb_shows_timeline_from_dates();

-- Backfill existing shows (fires the trigger's logic by hand).
update public.tb_shows set
  rehearsal_weeks = greatest(round((first_preview - rehearsal_start) / 7.0), 0),
  first_perf = first_preview
where rehearsal_start is not null and first_preview is not null;
update public.tb_shows set
  run_weeks = greatest(ceil((closing - first_preview + 1) / 7.0) - tech_weeks, 1)
where first_preview is not null and closing is not null;

-- ---------- budget lines: pre-production + weekly running ----------
alter table public.tb_budget_lines
  add column pre_qty numeric not null default 1,
  add column pre_rate_pence bigint not null default 0,
  add column pre_x numeric,               -- null: rehearsal weeks for wages lines, else 1
  add column run_qty numeric not null default 1,
  add column run_rate_pence bigint not null default 0,
  add column run_x numeric not null default 1,
  add column wages boolean not null default false,
  add column v2 boolean not null default false;

create or replace function public.tb_budget_lines_from_v1() returns trigger
language plpgsql set search_path = '' as $$
declare s public.tb_shows%rowtype; running numeric;
begin
  if (tg_op = 'INSERT' and not new.v2)
     or (tg_op = 'UPDATE' and (new.calc_type, new.qty, new.unit_rate_pence, new.weeks) is distinct from (old.calc_type, old.qty, old.unit_rate_pence, old.weeks)) then
    new.wages := new.calc_type = 'people';
    if new.calc_type = 'people' then
      select sh.* into s from public.tb_shows sh join public.tb_budget_versions v on v.show_id = sh.id where v.id = new.version_id;
      running := coalesce(s.tech_weeks, 1) + coalesce(s.run_weeks, 3);
      new.pre_qty := new.qty; new.run_qty := new.qty;
      new.pre_rate_pence := new.unit_rate_pence; new.run_rate_pence := new.unit_rate_pence;
      new.run_x := 1;
      new.pre_x := case when new.weeks = coalesce(s.rehearsal_weeks, 4) + running then null else greatest(new.weeks - running, 0) end;
    else
      new.pre_qty := case when new.calc_type = 'qty_rate' then new.qty else 1 end;
      new.pre_rate_pence := new.unit_rate_pence;
      new.pre_x := 1;
      new.run_rate_pence := 0;
    end if;
  end if;
  return new;
end $$;

create trigger tb_budget_lines_from_v1 before insert or update on public.tb_budget_lines
  for each row execute function public.tb_budget_lines_from_v1();

-- Backfill: touching calc_type with a no-op doesn't fire (values unchanged), so map directly.
update public.tb_budget_lines l set
  wages = l.calc_type = 'people',
  pre_qty = case when l.calc_type in ('people', 'qty_rate') then l.qty else 1 end,
  run_qty = l.qty,
  pre_rate_pence = l.unit_rate_pence,
  run_rate_pence = case when l.calc_type = 'people' then l.unit_rate_pence else 0 end,
  run_x = 1,
  pre_x = case
    when l.calc_type <> 'people' then 1
    when l.weeks = s.rehearsal_weeks + s.tech_weeks + s.run_weeks then null
    else greatest(l.weeks - s.tech_weeks - s.run_weeks, 0) end
from public.tb_budget_versions v join public.tb_shows s on s.id = v.show_id
where v.id = l.version_id;

-- ---------- master lines ----------
alter table public.tb_master_lines add column wages boolean not null default false;
update public.tb_master_lines set wages = calc_type = 'people';

-- ---------- income tables ----------
create table public.tb_performances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_id uuid not null references public.tb_shows (id) on delete cascade,
  perf_date date not null,
  kind text not null default 'eve' check (kind in ('eve', 'mat')),
  capacity integer,
  sold integer not null default 0,
  comps integer not null default 0,
  gross_pence bigint not null default 0,
  entered boolean not null default false,
  created_at timestamptz not null default now()
);
create index tb_performances_show_idx on public.tb_performances (show_id, perf_date);
create index tb_performances_user_idx on public.tb_performances (user_id);

create table public.tb_income_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_id uuid not null references public.tb_shows (id) on delete cascade,
  name text not null,
  amount_pence bigint not null default 0,
  received boolean not null default false,
  sort_order numeric not null default 0,
  created_at timestamptz not null default now()
);
create index tb_income_lines_show_idx on public.tb_income_lines (show_id);
create index tb_income_lines_user_idx on public.tb_income_lines (user_id);

create table public.tb_royalties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_id uuid not null references public.tb_shows (id) on delete cascade,
  name text not null,
  pct numeric not null default 0,
  base text not null default 'nbor' check (base in ('gbor', 'nbor')),
  sort_order numeric not null default 0,
  created_at timestamptz not null default now()
);
create index tb_royalties_show_idx on public.tb_royalties (show_id);
create index tb_royalties_user_idx on public.tb_royalties (user_id);

do $$
declare t text;
begin
  foreach t in array array['tb_performances', 'tb_income_lines', 'tb_royalties']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner', t
    );
  end loop;
end $$;
