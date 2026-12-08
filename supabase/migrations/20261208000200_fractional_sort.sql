-- Company members slot in between master lines in the order they were typed, so sort_order needs fractions.
alter table public.tb_budget_lines alter column sort_order type numeric using sort_order::numeric;
