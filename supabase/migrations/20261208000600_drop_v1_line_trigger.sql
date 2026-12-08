-- The first app version is no longer live; stop mapping its columns onto new lines.
drop trigger if exists tb_budget_lines_from_v1 on public.tb_budget_lines;
drop function if exists public.tb_budget_lines_from_v1();
