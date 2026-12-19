select plan(24);

select tests.create_user('sync-a@test.local') as a \gset
select tests.create_user('sync-b@test.local') as b \gset

select tests.login(:'a');

-- 1. insert
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a1","type":"insert","entity":"goals",
  "entity_id":"00000000-0000-0000-0000-00000000f001","patch":{"title":"Run 10k","category":"fitness","owner_id":"00000000-0000-0000-0000-000000000000"}}]'::jsonb)->0->>'status',
  'applied', 'offline insert applied');
select is((select owner_id from public.goals where id='00000000-0000-0000-0000-00000000f001'), :'a'::uuid, 'client-sent owner_id ignored');
select is((select status::text from public.goals where id='00000000-0000-0000-0000-00000000f001'), 'active', 'column defaults apply to omitted fields');

-- 2. idempotent replay (same op_id after a lost response)
select is((public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a1","type":"insert","entity":"goals",
  "entity_id":"00000000-0000-0000-0000-00000000f001","patch":{"title":"Run 10k"}}]'::jsonb)->0->>'replayed'), 'true', 'replayed op returns stored result');
select is((select count(*)::int from public.goals where title='Run 10k'), 1, 'no duplicate created on retry');

-- 3. clean update with matching base
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a2","type":"update","entity":"goals",
  "entity_id":"00000000-0000-0000-0000-00000000f001","patch":{"title":"Run 21k"},"base":{"title":"Run 10k"},"base_version":1}]'::jsonb)->0->>'status',
  'applied', 'update with matching base applied');
select is((select version from public.goals where id='00000000-0000-0000-0000-00000000f001'), 2, 'server increments version');

-- 4. second device edited title offline from the old base → conflict, nothing overwritten
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a3","type":"update","entity":"goals",
  "entity_id":"00000000-0000-0000-0000-00000000f001","patch":{"title":"Marathon"},"base":{"title":"Run 10k"},"base_version":1}]'::jsonb)->0->>'status',
  'conflict', 'concurrent edit of same field detected');
select is((select title from public.goals where id='00000000-0000-0000-0000-00000000f001'), 'Run 21k', 'server value not silently overwritten');
select is((select fields from public.sync_conflicts where op_id='00000000-0000-0000-0000-0000000000a3'), array['title'], 'conflict recorded with field list');

-- 5. second device edited a DIFFERENT field from the old base → safe merge
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a4","type":"update","entity":"goals",
  "entity_id":"00000000-0000-0000-0000-00000000f001","patch":{"notes":"Train 4x/week"},"base":{"notes":null},"base_version":1}]'::jsonb)->0->>'status',
  'applied', 'non-overlapping concurrent edits merge');
select results_eq($$ select title, notes from public.goals where id='00000000-0000-0000-0000-00000000f001' $$,
                  $$ values ('Run 21k'::text, 'Train 4x/week'::text) $$, 'both edits preserved');

-- 6. last-write-wins entities (one mood per day, deterministic id from two devices)
select public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a5","type":"insert","entity":"mood_logs",
  "entity_id":"00000000-0000-0000-0000-00000000e001","patch":{"log_date":"2026-12-19","mood":"good"}}]'::jsonb);
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a6","type":"insert","entity":"mood_logs",
  "entity_id":"00000000-0000-0000-0000-00000000e001","patch":{"log_date":"2026-12-19","mood":"excellent"}}]'::jsonb)->0->>'status',
  'applied', 'duplicate deterministic insert becomes update (lww)');
select is((select mood::text from public.mood_logs where id='00000000-0000-0000-0000-00000000e001'), 'excellent', 'latest mood kept');

-- 7. rejected ops carry a reason and are NOT recorded (can be retried)
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a7","type":"insert","entity":"secrets",
  "entity_id":"00000000-0000-0000-0000-00000000d001","patch":{}}]'::jsonb)->0->>'status', 'rejected', 'unknown entity rejected');
select ok(not exists(select 1 from public.sync_operations where op_id='00000000-0000-0000-0000-0000000000a7'), 'rejected op not recorded');
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000a8","type":"update","entity":"npd_approval_decisions",
  "entity_id":"00000000-0000-0000-0000-00000000d001","patch":{"decision":"approved"}}]'::jsonb)->0->>'code', '42501', 'approval decisions cannot be updated via sync');

-- 8. a batch keeps going after one failing op
select is((select string_agg(x->>'status', ',') from jsonb_array_elements(public.sync_push('[
  {"op_id":"00000000-0000-0000-0000-0000000000b1","type":"insert","entity":"habits","entity_id":"00000000-0000-0000-0000-00000000c001","patch":{"name":"Read 20 pages"}},
  {"op_id":"00000000-0000-0000-0000-0000000000b2","type":"insert","entity":"habits","entity_id":"00000000-0000-0000-0000-00000000c002","patch":{"name":""}},
  {"op_id":"00000000-0000-0000-0000-0000000000b3","type":"insert","entity":"habits","entity_id":"00000000-0000-0000-0000-00000000c003","patch":{"name":"Walk"}}]'::jsonb)) x),
  'applied,rejected,applied', 'one invalid op does not block the batch');

-- 9. soft delete creates a tombstone that syncs
select is(public.sync_push('[{"op_id":"00000000-0000-0000-0000-0000000000b4","type":"delete","entity":"habits","entity_id":"00000000-0000-0000-0000-00000000c003"}]'::jsonb)->0->>'status',
  'applied', 'delete applied');
select isnt((select deleted_at from public.habits where id='00000000-0000-0000-0000-00000000c003'), null, 'tombstone kept for sync');

-- 10. pull: recent rows are returned but cursor does not pass them (commit-safety window)
select ok((select jsonb_array_length(public.sync_pull(0, 500)->'rows')) >= 5, 'pull returns my changes');
select is((public.sync_pull(0, 500)->>'cursor')::bigint, 0::bigint, 'cursor held back while rows are inside the safety window');
select tests.logout();

-- age the rows so the cursor can advance
do $$ declare t text; begin
  for t in select name from public.sync_entities loop
    execute format('alter table public.%I disable trigger user', t);
    execute format('update public.%I set updated_at = now() - interval ''5 minutes''', t);
    execute format('alter table public.%I enable trigger user', t);
  end loop;
end $$;
select tests.login(:'a');
select ok((public.sync_pull(0, 500)->>'cursor')::bigint > 0, 'cursor advances past settled rows');
select tests.logout();

-- 11. pull is RLS-filtered: B never receives A's private rows
select tests.login(:'b');
select ok(not exists(select 1 from jsonb_array_elements(public.sync_pull(0, 1000)->'rows') r
                     where (r->'row'->>'owner_id')::uuid = :'a'::uuid and r->>'entity' in ('goals','mood_logs','habits')),
          'another user''s private rows never sync to me');
select tests.logout();

select * from finish();
