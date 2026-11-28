-- BizPilot: app update control and live sync.

-- Which app builds may still be used. The owner edits this in the Supabase
-- dashboard (Table editor → app_config):
--   min_build    phones on an older build must update before continuing
--   latest_build phones on an older build are told a new version exists
-- Build numbers are the "+N" in pubspec.yaml's version (0.8.0+8 → 8).
create table public.app_config (
  platform     text primary key check (platform in ('android', 'ios', 'web')),
  min_build    integer not null default 0 check (min_build >= 0),
  latest_build integer not null default 0 check (latest_build >= 0),
  store_url    text,
  updated_at   timestamptz not null default now()
);
alter table public.app_config enable row level security;
-- Everyone (even before sign-in) can read it; nobody can write it from the app.
create policy app_config_read on public.app_config for select to anon, authenticated using (true);

insert into public.app_config (platform, store_url) values
  ('android', 'https://play.google.com/store/apps/details?id=app.bizpilot.bizpilot'),
  ('ios', null),
  ('web', null)
on conflict (platform) do nothing;

-- Live sync: phones are told the moment a new op lands, instead of waiting
-- for the next 30-second check. Realtime applies RLS per subscriber, so each
-- phone only hears about businesses it belongs to.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ledger_ops') then
    alter publication supabase_realtime add table public.ledger_ops;
  end if;
end $$;
