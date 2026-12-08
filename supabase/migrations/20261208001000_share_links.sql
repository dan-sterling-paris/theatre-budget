-- Read-only share links: a secret token gives people without a login a live view of one show.
create table public.tb_share_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_id uuid not null references public.tb_shows (id) on delete cascade,
  token text not null unique check (length(token) >= 24),
  label text not null default '',
  sections jsonb not null default '{"summary": true, "detail": true, "income": true, "ttr": true, "boxoffice": true, "spend": false}',
  hide_names boolean not null default true,
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index tb_share_links_show_idx on public.tb_share_links (show_id);
create index tb_share_links_user_idx on public.tb_share_links (user_id);
alter table public.tb_share_links enable row level security;
create policy tb_share_links_owner on public.tb_share_links for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The only way in for viewers: returns just what the link allows, or null.
create or replace function public.tb_shared_budget(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l public.tb_share_links%rowtype;
  s public.tb_shows%rowtype;
  sec jsonb;
begin
  if p_token is null or length(p_token) < 24 then return null; end if;
  select * into l from public.tb_share_links where token = p_token and revoked_at is null;
  if not found then return null; end if;
  select * into s from public.tb_shows where id = l.show_id;
  if not found then return null; end if;
  sec := l.sections;
  update public.tb_share_links set last_viewed_at = now() where id = l.id;

  return jsonb_build_object(
    'link', jsonb_build_object('label', l.label, 'sections', l.sections, 'hide_names', l.hide_names),
    'show', to_jsonb(s) - 'company_text' - 'user_id',
    'settings', (select to_jsonb(st) - 'user_id' from public.tb_settings st where st.user_id = s.user_id),
    'lines', coalesce((
      select jsonb_agg(x.j order by x.sort_order, x.created_at)
      from (
        select b.sort_order, b.created_at,
          (to_jsonb(b) - 'notes' - 'user_id' - 'company_key')
          || case when l.hide_names and b.source = 'company'
               then jsonb_build_object('name', 'Company member ' || row_number() over (partition by b.department order by b.sort_order, b.created_at))
               else '{}'::jsonb end as j
        from public.tb_budget_lines b
        where b.version_id = s.current_version_id
      ) x), '[]'::jsonb),
    'expenses', case when coalesce((sec->>'spend')::boolean, false) then coalesce((
      select jsonb_agg(to_jsonb(e) - 'supplier' - 'note' - 'user_id' order by e.spent_on)
      from public.tb_expenses e where e.show_id = s.id), '[]'::jsonb) else '[]'::jsonb end,
    'performances', case when coalesce((sec->>'boxoffice')::boolean, false) or coalesce((sec->>'income')::boolean, false) then coalesce((
      select jsonb_agg(to_jsonb(p) - 'user_id' order by p.perf_date, p.kind desc)
      from public.tb_performances p where p.show_id = s.id), '[]'::jsonb) else '[]'::jsonb end,
    'royalties', case when coalesce((sec->>'income')::boolean, false) then coalesce((
      select jsonb_agg(to_jsonb(r) - 'user_id' order by r.sort_order)
      from public.tb_royalties r where r.show_id = s.id), '[]'::jsonb) else '[]'::jsonb end,
    'income_lines', case when coalesce((sec->>'income')::boolean, false) then coalesce((
      select jsonb_agg(to_jsonb(i) - 'user_id' order by i.sort_order)
      from public.tb_income_lines i where i.show_id = s.id), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;

revoke all on function public.tb_shared_budget(text) from public;
grant execute on function public.tb_shared_budget(text) to anon, authenticated;
