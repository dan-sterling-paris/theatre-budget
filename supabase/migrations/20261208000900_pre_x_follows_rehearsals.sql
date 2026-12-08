-- A blank pre-production X now means "follow the rehearsal weeks" for every line, not only wages.
-- Pin existing non-wages lines to 1 so their costs don't change.
update public.tb_budget_lines set pre_x = 1 where pre_x is null and not wages;
