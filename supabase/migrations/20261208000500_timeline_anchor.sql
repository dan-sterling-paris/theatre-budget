-- Timelines can be set from the start date (default) or worked back from the closing date.
alter table public.tb_shows
  add column timeline_anchor text not null default 'start' check (timeline_anchor in ('start', 'closing'));
