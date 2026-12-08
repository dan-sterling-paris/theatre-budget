-- Theatre Tax Relief: rates in settings, per-show switches, per-line qualifying flag and UK share.
alter table public.tb_settings
  add column ttr_rate_pct numeric not null default 40,
  add column ttr_touring_rate_pct numeric not null default 45,
  add column ttr_cap_pct numeric not null default 80;

alter table public.tb_shows
  add column ttr_enabled boolean not null default true,
  add column ttr_touring boolean not null default false,
  add column ttr_in_recoup boolean not null default true;
update public.tb_shows set ttr_touring = true where scale = 'Touring';

alter table public.tb_master_lines add column ttr boolean not null default true;
alter table public.tb_budget_lines
  add column ttr boolean not null default true,
  add column ttr_uk_pct numeric not null default 100;

-- Same guess as the app (src/master/masterText.ts guessTtr): marketing, admin, finance etc. are not core.
update public.tb_master_lines set ttr = false
where (department || ' ' || name) ~* '(press|marketing|advertis|publicity|public relations|\mpr\M|admin|insurance|legal|accounting|audit|bank|financ|interest|sundry|royalt|front of house|box office|deposit)';
update public.tb_budget_lines set ttr = false
where source <> 'company'
  and (department || ' ' || name) ~* '(press|marketing|advertis|publicity|public relations|\mpr\M|admin|insurance|legal|accounting|audit|bank|financ|interest|sundry|royalt|front of house|box office|deposit)';
