-- =====================================================================
-- LIFE PLANNER 2.0 — 0002 PERSONAL MODULES
-- Privacy wall: every table here has ONE policy: owner_id = auth.uid().
-- No organization role (owner/manager) can read personal data.
-- =====================================================================

create or replace function public.attach_private(tbl regclass) returns void
language plpgsql as $$
begin
  perform public.attach_sync(tbl);
  execute format('alter table %s enable row level security', tbl);
  execute format('create policy private_owner on %s for all
                  using (owner_id = auth.uid()) with check (owner_id = auth.uid())', tbl);
end $$;

-- Validates that a child row's parent belongs to the same owner
create or replace function public.assert_same_owner(p_table regclass, p_id uuid, p_owner uuid) returns void
language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid;
begin
  if p_id is null then return; end if;
  execute format('select owner_id from %s where id = $1', p_table) into v_owner using p_id;
  if v_owner is null or v_owner <> coalesce(auth.uid(), p_owner) then
    raise exception 'Parent record not found' using errcode = '23503';
  end if;
end $$;

create type public.mood as enum ('excellent','good','normal','bad','very_bad');
create type public.goal_category as enum
  ('career','financial','family','health','fitness','education','religion','personal_development','travel','other');
create type public.goal_status as enum ('not_started','active','completed','paused','cancelled');

-- ------------------------------- GOALS --------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  description text,
  category public.goal_category not null default 'other',
  start_date date,
  target_date date,
  target_value numeric(14,2),
  current_value numeric(14,2) not null default 0,
  unit text,
  priority public.task_priority not null default 'medium',
  status public.goal_status not null default 'active',
  notes text,
  completed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (target_date is null or start_date is null or target_date >= start_date),
  check (target_value is null or target_value > 0)
);
select public.attach_private('public.goals');

create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  kind text not null default 'milestone' check (kind in ('milestone','action_step')),
  title text not null check (length(title) between 1 and 200),
  due_date date,
  is_done boolean not null default false,
  done_at timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.goal_milestones');
create index on public.goal_milestones (goal_id);

-- ------------------------------- HABITS -------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  description text,
  habit_type text not null default 'boolean' check (habit_type in ('boolean','numeric','duration','count')),
  target_value numeric(10,2) not null default 1 check (target_value > 0),
  unit text,
  frequency text not null default 'daily' check (frequency in ('daily','weekly','monthly','custom')),
  schedule_days smallint[] not null default '{0,1,2,3,4,5,6}',
  times_per_period int not null default 1 check (times_per_period between 1 and 31),
  color text not null default '#7FC8A9',
  icon text,
  start_date date not null default current_date,
  reminder_time time,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (schedule_days <@ array[0,1,2,3,4,5,6]::smallint[])
);
select public.attach_private('public.habits');

create table public.habit_logs (
  id uuid primary key,                    -- deterministic uuid v5(habit_id + date) from client
  owner_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  log_date date not null,
  value numeric(10,2) not null default 1 check (value >= 0),
  note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.habit_logs');
create unique index habit_logs_one_per_day on public.habit_logs (habit_id, log_date) where deleted_at is null;

-- ------------------------------ CALENDAR ------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  location text,
  category text not null default 'personal',
  color text,
  recurrence jsonb,                        -- {freq: daily|weekly|monthly|yearly, interval, until, byweekday[]}
  reminder_minutes int check (reminder_minutes is null or reminder_minutes between 0 and 40320),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (ends_at is null or ends_at >= starts_at)
);
select public.attach_private('public.events');
create index on public.events (owner_id, starts_at);

create table public.important_dates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 160),
  date_type text not null default 'birthday'
    check (date_type in ('birthday','anniversary','wedding','family','personal','custom')),
  event_date date not null,               -- original date; recurs yearly
  year_known boolean not null default true,
  relationship text,
  notes text,
  reminder_days int[] not null default '{1,7}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.important_dates');

-- ------------------------------- TRAVEL -------------------------------
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 160),
  destination text not null,
  country text,
  start_date date not null,
  end_date date not null,
  description text,
  budget_minor bigint check (budget_minor is null or budget_minor >= 0),
  currency char(3) not null default 'EGP',
  transportation text,
  accommodation text,
  companions text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (end_date >= start_date)
);
select public.attach_private('public.trips');

create table public.trip_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  kind text not null default 'activity' check (kind in ('itinerary','activity','place','reservation','document')),
  day_date date,
  start_time time,
  title text not null check (length(title) between 1 and 200),
  location text,
  confirmation_code text,
  notes text,
  is_done boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.trip_items');
create index on public.trip_items (trip_id);

create table public.trip_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  category text not null default 'other',
  description text,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null,
  spent_on date not null default current_date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.trip_expenses');
create index on public.trip_expenses (trip_id);

create table public.trip_packing_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  label text not null check (length(label) between 1 and 160),
  category text,
  quantity int not null default 1 check (quantity > 0),
  is_packed boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.trip_packing_items');
create index on public.trip_packing_items (trip_id);

-- ------------------------------ FITNESS -------------------------------
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  activity_type text not null check (activity_type in ('walking','running','cycling','gym','other')),
  activity_date date not null default current_date,
  started_at timestamptz,
  duration_min int not null check (duration_min between 1 and 1440),
  distance_m int check (distance_m is null or distance_m >= 0),
  steps int check (steps is null or steps >= 0),
  calories int check (calories is null or calories >= 0),
  notes text,
  source text not null default 'manual' check (source in ('manual','apple_health','health_connect','import')),
  external_id text,
  route jsonb,                             -- GeoJSON LineString when GPS data was imported
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.activities');
create index on public.activities (owner_id, activity_date);
create unique index activities_external on public.activities (owner_id, source, external_id) where external_id is not null;

-- ------------------------------ FINANCE -------------------------------
create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  kind text not null default 'bank' check (kind in ('cash','bank','card','wallet','savings','investment')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  opening_balance_minor bigint not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.financial_accounts');

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  target_minor bigint not null check (target_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  target_date date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.savings_goals');

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.financial_accounts(id) on delete restrict,
  kind text not null check (kind in ('income','expense','transfer')),
  category text not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  occurred_on date not null default current_date,
  note text,
  transfer_account_id uuid references public.financial_accounts(id) on delete restrict,
  transfer_amount_minor bigint check (transfer_amount_minor is null or transfer_amount_minor > 0),
  savings_goal_id uuid references public.savings_goals(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check ((kind = 'transfer') = (transfer_account_id is not null))
);
select public.attach_private('public.transactions');
create index on public.transactions (owner_id, occurred_on);

-- Never mix currencies: transaction currency must equal its account currency;
-- a cross-currency transfer must state the received amount explicitly.
create or replace function public.tg_txn_currency() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.financial_accounts; b public.financial_accounts;
begin
  select * into a from public.financial_accounts where id = new.account_id;
  if a.id is null or a.owner_id <> new.owner_id then raise exception 'Account not found' using errcode='23503'; end if;
  if a.currency <> new.currency then
    raise exception 'Transaction currency % does not match account currency %', new.currency, a.currency using errcode='22023';
  end if;
  if new.transfer_account_id is not null then
    select * into b from public.financial_accounts where id = new.transfer_account_id;
    if b.id is null or b.owner_id <> new.owner_id then raise exception 'Target account not found' using errcode='23503'; end if;
    if b.currency <> a.currency and new.transfer_amount_minor is null then
      raise exception 'Cross-currency transfer requires the received amount (explicit rate)' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
create trigger txn_currency before insert or update on public.transactions
  for each row execute function public.tg_txn_currency();

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  category text,                           -- null = overall monthly budget
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.budgets');
create unique index budgets_unique on public.budgets (owner_id, month, coalesce(category,''), currency) where deleted_at is null;

create table public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  base char(3) not null, quote char(3) not null,
  rate numeric(18,8) not null check (rate > 0),
  as_of date not null default current_date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (base <> quote)
);
select public.attach_private('public.exchange_rates');

-- ------------------------------ READING -------------------------------
create table public.books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  author text,
  isbn text,
  cover_url text,
  category text,
  total_pages int check (total_pages is null or total_pages > 0),
  current_page int not null default 0 check (current_page >= 0),
  status text not null default 'want_to_read' check (status in ('want_to_read','reading','completed','on_hold')),
  started_on date,
  completed_on date,
  rating smallint check (rating between 1 and 5),
  review text,
  is_favorite boolean not null default false,
  shelf text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq'),
  check (total_pages is null or current_page <= total_pages)
);
select public.attach_private('public.books');

create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  session_date date not null default current_date,
  pages_read int not null check (pages_read >= 0),
  minutes int check (minutes is null or minutes >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.reading_sessions');
create index on public.reading_sessions (book_id);

-- ------------------------- JOURNAL & MOOD -----------------------------
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null default current_date,
  title text,
  body text,
  mood public.mood,
  gratitude text[] not null default '{}',
  highlights text,
  challenges text,
  reflections text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.journal_entries');
create index on public.journal_entries (owner_id, entry_date);

create table public.mood_logs (
  id uuid primary key,                     -- deterministic uuid v5(owner + date) from client
  owner_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  mood public.mood not null,
  note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.mood_logs');
create unique index mood_one_per_day on public.mood_logs (owner_id, log_date) where deleted_at is null;

-- ----------------------- PERSONAL DEVELOPMENT -------------------------
create table public.learning_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  kind text not null default 'course' check (kind in ('course','skill','certification','program','other')),
  status text not null default 'active' check (status in ('planned','active','completed','paused','cancelled')),
  provider text,
  start_date date,
  deadline date,
  target_hours numeric(8,2) check (target_hours is null or target_hours > 0),
  progress_pct numeric(5,2) not null default 0 check (progress_pct between 0 and 100),
  goal_id uuid references public.goals(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.learning_projects');

create table public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.learning_projects(id) on delete cascade,
  session_date date not null default current_date,
  minutes int not null check (minutes between 1 and 1440),
  note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, version int not null default 1,
  server_seq bigint not null default nextval('public.sync_seq')
);
select public.attach_private('public.learning_sessions');

-- Child rows must reference a parent owned by the same user (defence in depth)
create or replace function public.tg_private_parent() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_same_owner(tg_argv[0]::regclass, (to_jsonb(new)->>tg_argv[1])::uuid, new.owner_id);
  return new;
end $$;
create trigger parent_check before insert or update on public.goal_milestones   for each row execute function public.tg_private_parent('public.goals','goal_id');
create trigger parent_check before insert or update on public.habit_logs        for each row execute function public.tg_private_parent('public.habits','habit_id');
create trigger parent_check before insert or update on public.trip_items        for each row execute function public.tg_private_parent('public.trips','trip_id');
create trigger parent_check before insert or update on public.trip_expenses     for each row execute function public.tg_private_parent('public.trips','trip_id');
create trigger parent_check before insert or update on public.trip_packing_items for each row execute function public.tg_private_parent('public.trips','trip_id');
create trigger parent_check before insert or update on public.reading_sessions  for each row execute function public.tg_private_parent('public.books','book_id');
create trigger parent_check before insert or update on public.learning_sessions for each row execute function public.tg_private_parent('public.learning_projects','project_id');
