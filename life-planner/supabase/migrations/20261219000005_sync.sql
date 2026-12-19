-- =====================================================================
-- LIFE PLANNER 2.0 — 0005 OFFLINE SYNC (Decision 1)
-- sync_push : idempotent (op_id), field-level 3-way merge, conflicts captured
-- sync_pull : RLS-filtered changes after a monotonic server_seq cursor
-- Both are SECURITY INVOKER → every row passes RLS and all triggers.
-- =====================================================================

create table public.sync_entities (
  name        text primary key,
  policy      text not null check (policy in ('merge','strict','lww')),
  client_ops  text[] not null default '{insert,update,delete}'
);
insert into public.sync_entities(name, policy, client_ops) values
 ('profiles','merge','{update}'), ('user_settings','merge','{insert,update}'),
 ('organizations','merge','{update}'), ('departments','merge','{insert,update,delete}'),
 ('org_members','merge','{insert,update,delete}'), ('org_invitations','merge','{insert,update,delete}'),
 ('goals','merge','{insert,update,delete}'), ('goal_milestones','merge','{insert,update,delete}'),
 ('habits','merge','{insert,update,delete}'), ('habit_logs','lww','{insert,update,delete}'),
 ('events','merge','{insert,update,delete}'), ('important_dates','merge','{insert,update,delete}'),
 ('trips','merge','{insert,update,delete}'), ('trip_items','merge','{insert,update,delete}'),
 ('trip_expenses','merge','{insert,update,delete}'), ('trip_packing_items','merge','{insert,update,delete}'),
 ('activities','merge','{insert,update,delete}'),
 ('financial_accounts','merge','{insert,update,delete}'), ('savings_goals','merge','{insert,update,delete}'),
 ('transactions','merge','{insert,update,delete}'), ('budgets','merge','{insert,update,delete}'),
 ('exchange_rates','merge','{insert,update,delete}'),
 ('books','merge','{insert,update,delete}'), ('reading_sessions','merge','{insert,update,delete}'),
 ('journal_entries','merge','{insert,update,delete}'), ('mood_logs','lww','{insert,update,delete}'),
 ('learning_projects','merge','{insert,update,delete}'), ('learning_sessions','merge','{insert,update,delete}'),
 ('projects','merge','{insert,update,delete}'), ('project_members','merge','{insert,update,delete}'),
 ('project_milestones','merge','{insert,update,delete}'), ('project_dependencies','merge','{insert,update,delete}'),
 ('task_categories','merge','{insert,update,delete}'), ('tasks','merge','{insert,update,delete}'),
 ('task_collaborators','merge','{insert,update,delete}'), ('task_checklist_items','merge','{insert,update,delete}'),
 ('task_dependencies','merge','{insert,update,delete}'), ('task_departments','merge','{insert,update,delete}'),
 ('meetings','merge','{insert,update,delete}'), ('meeting_participants','merge','{insert,update,delete}'),
 ('meeting_action_items','merge','{insert,update,delete}'),
 ('notifications','merge','{update}'), ('comments','merge','{insert,update,delete}'),
 ('attachments','merge','{insert,update,delete}'), ('automations','merge','{insert,update}'),
 ('push_tokens','merge','{insert,update,delete}'),
 ('npd_projects','strict','{insert,update,delete}'), ('npd_project_members','merge','{insert,update,delete}'),
 ('npd_project_departments','merge','{insert,update,delete}'),
 ('npd_stage_requirements','merge','{insert,update,delete}'), ('npd_task_templates','merge','{insert,update,delete}'),
 ('npd_checklist_items','merge','{insert,update,delete}'), ('npd_stage_plan','merge','{update}'),
 ('npd_stage_data','strict','{insert,update,delete}'), ('npd_stage_history','strict','{}'),
 ('npd_risks','merge','{insert,update,delete}'),
 ('npd_formulations','strict','{insert,update,delete}'), ('npd_formulation_items','strict','{insert,update,delete}'),
 ('npd_samples','strict','{insert,update,delete}'),
 ('npd_costings','strict','{insert,update,delete}'), ('npd_costing_lines','strict','{insert,update,delete}'),
 ('npd_forecasts','strict','{insert,update,delete}'), ('stock_items','strict','{insert,update,delete}'),
 ('unit_conversions','strict','{insert,update,delete}'), ('npd_performance','merge','{insert,update,delete}'),
 ('npd_approval_requests','strict','{insert,update}'), ('npd_approval_decisions','strict','{insert}');
alter table public.sync_entities enable row level security;
create policy se_read on public.sync_entities for select using (true);

create table public.sync_operations (
  op_id       uuid primary key,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  entity      text not null,
  entity_id   uuid not null,
  op_type     text not null,
  status      text not null,
  result      jsonb not null,
  created_at  timestamptz not null default now()
);
create index on public.sync_operations (owner_id, created_at desc);
alter table public.sync_operations enable row level security;
create policy so_read on public.sync_operations for select using (owner_id = auth.uid());
create policy so_ins  on public.sync_operations for insert with check (owner_id = auth.uid());

create table public.sync_conflicts (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users(id) on delete cascade,
  op_id        uuid not null,
  entity       text not null,
  entity_id    uuid not null,
  fields       text[] not null,
  client_patch jsonb not null,
  base         jsonb,
  server_row   jsonb not null,
  status       text not null default 'open' check (status in ('open','resolved')),
  resolution   text check (resolution in ('keep_server','keep_client','merged')),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create index on public.sync_conflicts (owner_id, status);
alter table public.sync_conflicts enable row level security;
create policy sc_all on public.sync_conflicts for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Columns a client may write for an entity (server-owned columns removed)
create or replace function public.sync_writable_columns(p_entity text) returns text[]
language sql stable as $$
  select coalesce(array_agg(a.attname::text), '{}') from pg_attribute a
   where a.attrelid = format('public.%I', p_entity)::regclass and a.attnum > 0 and not a.attisdropped
     and a.attname not in ('owner_id','version','server_seq','updated_at')
$$;

create or replace function public.sync_push(p_ops jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  op jsonb; ent public.sync_entities; v_existing jsonb; v_result jsonb; v_results jsonb := '[]';
  v_type text; v_entity text; v_id uuid; v_patch jsonb; v_base jsonb; v_base_version int;
  v_cols text[]; v_keys text[]; v_cur jsonb; v_row jsonb; v_conflicts text[]; k text; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode='28000'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 200 then
    raise exception 'ops must be an array of at most 200 operations' using errcode='22023';
  end if;

  for op in select * from jsonb_array_elements(p_ops) loop
    v_type := op->>'type'; v_entity := op->>'entity'; v_id := (op->>'entity_id')::uuid;
    v_patch := coalesce(op->'patch', '{}'::jsonb); v_base := op->'base';
    v_base_version := (op->>'base_version')::int;

    select result into v_existing from public.sync_operations where op_id = (op->>'op_id')::uuid and owner_id = v_uid;
    if v_existing is not null then
      v_results := v_results || jsonb_build_array(v_existing || jsonb_build_object('replayed', true));
      continue;
    end if;

    begin
      select * into ent from public.sync_entities where name = v_entity;
      if ent.name is null then raise exception 'Unknown entity %', v_entity using errcode='22023'; end if;
      if not (v_type = any(ent.client_ops)) then
        raise exception 'Operation % is not allowed on %', v_type, v_entity using errcode='42501';
      end if;
      v_cols := public.sync_writable_columns(v_entity);
      select coalesce(array_agg(key), '{}') into v_keys from jsonb_object_keys(v_patch) key
       where key = any(v_cols) and key <> 'id';
      v_conflicts := '{}';

      if v_type = 'insert' then
        v_patch := v_patch || jsonb_build_object('id', v_id);
        begin
          execute format('insert into public.%I (id%s) select id%s from jsonb_populate_record(null::public.%I, $1) returning to_jsonb(%I.*)',
            v_entity,
            (select coalesce(string_agg(', ' || quote_ident(c), ''), '') from unnest(v_keys) c),
            (select coalesce(string_agg(', ' || quote_ident(c), ''), '') from unnest(v_keys) c),
            v_entity, v_entity)
          into v_row using v_patch;
        exception when unique_violation then
          if ent.policy <> 'lww' then raise; end if;
          v_type := 'update';            -- same deterministic id created on another device: last write wins
          v_base := null;
        end;
      end if;

      if v_type in ('update','delete') then
        execute format('select to_jsonb(t.*) from public.%I t where t.id = $1 for update', v_entity) into v_cur using v_id;
        if v_cur is null then raise exception 'Record not found or access denied' using errcode='42501'; end if;

        if v_type = 'update' and ent.policy <> 'lww' then
          foreach k in array v_keys loop
            if v_base ? k and (v_cur->k) is distinct from (v_base->k) and (v_cur->k) is distinct from (v_patch->k) then
              v_conflicts := v_conflicts || k;
            end if;
          end loop;
          if ent.policy = 'strict' and v_base_version is not null and (v_cur->>'version')::int <> v_base_version then
            select coalesce(array_agg(k2), '{}') into v_conflicts from unnest(v_keys) k2
             where (v_cur->k2) is distinct from (v_patch->k2);
          end if;
        end if;

        if array_length(v_conflicts, 1) > 0 then
          insert into public.sync_conflicts(owner_id, op_id, entity, entity_id, fields, client_patch, base, server_row)
          values (v_uid, (op->>'op_id')::uuid, v_entity, v_id, v_conflicts, v_patch, v_base, v_cur);
          v_result := jsonb_build_object('op_id', op->>'op_id', 'status', 'conflict', 'fields', to_jsonb(v_conflicts), 'row', v_cur);
        else
          if v_type = 'delete' then
            execute format('update public.%I t set deleted_at = clock_timestamp() where t.id = $1 returning to_jsonb(t.*)', v_entity)
              into v_row using v_id;
          elsif array_length(v_keys, 1) > 0 then
            execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) r) where t.id = $2 returning to_jsonb(t.*)',
              v_entity,
              (select string_agg(quote_ident(c), ', ') from unnest(v_keys) c),
              (select string_agg('r.' || quote_ident(c), ', ') from unnest(v_keys) c),
              v_entity)
            into v_row using v_patch, v_id;
          else
            v_row := v_cur;
          end if;
          if v_row is null then raise exception 'Update not permitted' using errcode='42501'; end if;
        end if;
      end if;

      if v_result is null then
        v_result := jsonb_build_object('op_id', op->>'op_id', 'status', 'applied', 'row', v_row);
      end if;
      insert into public.sync_operations(op_id, owner_id, entity, entity_id, op_type, status, result)
      values ((op->>'op_id')::uuid, v_uid, v_entity, v_id, op->>'type', v_result->>'status', v_result);
    exception when others then
      -- Not recorded: a rejected op can be corrected and retried with the same op_id
      v_result := jsonb_build_object('op_id', op->>'op_id', 'status', 'rejected', 'code', sqlstate, 'message', sqlerrm);
    end;
    v_results := v_results || jsonb_build_array(v_result);
    v_result := null; v_row := null; v_cur := null;
  end loop;
  return v_results;
end $$;

-- Pull: cursor only advances past rows older than the commit-safety window.
-- Transactions are bounded by statement_timeout (8 s on Supabase), so a row
-- that is > 30 s old can no longer be preceded by an in-flight lower seq.
create or replace function public.sync_pull(p_cursor bigint default 0, p_limit int default 500) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare v_sql text; v_rows jsonb; v_next bigint := p_cursor; v_count int; r jsonb; v_safe timestamptz := clock_timestamp() - interval '30 seconds';
  v_hit_recent boolean := false;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode='28000'; end if;
  p_limit := least(greatest(p_limit, 1), 1000);
  select string_agg(format('select %L as e, to_jsonb(t.*) as r, t.server_seq as s, t.updated_at as u from public.%I t where t.server_seq > $1',
                           name, name), ' union all ')
    into v_sql from public.sync_entities;
  execute format('select coalesce(jsonb_agg(jsonb_build_object(''entity'', e, ''row'', r, ''seq'', s, ''u'', u) order by s), ''[]'') from (%s order by s limit $2) x', v_sql)
    into v_rows using p_cursor, p_limit;
  v_count := jsonb_array_length(v_rows);
  for r in select * from jsonb_array_elements(v_rows) loop
    if (r->>'u')::timestamptz < v_safe and not v_hit_recent then v_next := (r->>'seq')::bigint;
    else v_hit_recent := true; end if;
  end loop;
  if v_count = p_limit and v_next = p_cursor then v_next := (v_rows->(v_count-1)->>'seq')::bigint; end if;
  return jsonb_build_object('rows', v_rows, 'cursor', v_next, 'has_more', v_count = p_limit,
                            'server_time', clock_timestamp());
end $$;

-- Ids the caller can currently see (used to drop rows after access is revoked)
create or replace function public.sync_visible_ids(p_entity text) returns uuid[]
language plpgsql stable security invoker set search_path = public as $$
declare v uuid[];
begin
  if not exists (select 1 from public.sync_entities where name = p_entity) then
    raise exception 'Unknown entity' using errcode='22023';
  end if;
  execute format('select coalesce(array_agg(id), ''{}'') from public.%I', p_entity) into v;
  return v;
end $$;

grant execute on function public.sync_push(jsonb) to authenticated;
grant execute on function public.sync_pull(bigint, int) to authenticated;
grant execute on function public.sync_visible_ids(text) to authenticated;
revoke execute on function public.sync_push(jsonb) from anon;
revoke execute on function public.sync_pull(bigint, int) from anon;
revoke execute on function public.sync_visible_ids(text) from anon;
