-- The new app saves both weeks and derived dates; the compatibility trigger would pin first_perf. Remove it.
drop trigger if exists tb_shows_timeline_from_dates on public.tb_shows;
drop function if exists public.tb_shows_timeline_from_dates();
