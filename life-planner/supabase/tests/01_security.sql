select plan(34);

-- ---------- Bootstrap ----------
select tests.create_user('owner@test.local', 'Ziad Owner') as a \gset
select tests.create_user('member@test.local', 'Mona Member') as b \gset
select tests.create_user('outsider@test.local', 'Omar Outsider') as c \gset
select tests.org_of(:'a') as org \gset

select is((select count(*)::int from public.departments where org_id = :'org'), 12, 'signup seeds 12 default departments');
select is((select role::text from public.org_members where org_id = :'org' and user_id = :'a'), 'owner', 'signup makes user owner of own org');
select ok((select count(*) from public.npd_stage_requirements where org_id = :'org' and stage = 7) = 9, 'Stage 7 seeded with 9 mandatory approvals');
select is((select count(*)::int from public.automations where org_id = :'org'), 8, '8 configurable automations seeded');

-- owner invites B as MANAGER of the org (highest non-owner role)
select tests.login(:'a');
insert into public.org_members(org_id, user_id, role, department_id)
values (:'org', :'b', 'manager', tests.dept(:'org','MKT'));
select tests.logout();

-- ---------- Privacy wall: personal data ----------
select tests.login(:'a');
insert into public.journal_entries(id, body, mood) values ('11111111-0000-0000-0000-000000000001', 'private thoughts', 'good');
insert into public.financial_accounts(id, name, currency) values ('11111111-0000-0000-0000-000000000002', 'Bank', 'EGP');
insert into public.transactions(account_id, kind, category, amount_minor, currency)
values ('11111111-0000-0000-0000-000000000002', 'expense', 'food', 12500, 'EGP');
insert into public.tasks(id, workspace, title) values ('11111111-0000-0000-0000-000000000003', 'personal', 'Call mom');
insert into public.habits(id, name) values ('11111111-0000-0000-0000-000000000004', 'Pray Fajr');
insert into public.mood_logs(id, log_date, mood) values (gen_random_uuid(), current_date, 'excellent');
select tests.logout();

select tests.login(:'b');   -- B is a MANAGER in A's org
select is((select count(*)::int from public.journal_entries), 0, 'org manager cannot read owner journal');
select is((select count(*)::int from public.transactions), 0, 'org manager cannot read owner transactions');
select is((select count(*)::int from public.tasks where workspace='personal'), 0, 'org manager cannot read owner personal tasks');
select is((select count(*)::int from public.habits), 0, 'org manager cannot read owner habits');
select is((select count(*)::int from public.mood_logs), 0, 'org manager cannot read owner mood logs');
-- writes to someone else's private row silently affect 0 rows
update public.journal_entries set body = 'hacked' where id = '11111111-0000-0000-0000-000000000001';
select tests.logout();
select is((select body from public.journal_entries where id='11111111-0000-0000-0000-000000000001'), 'private thoughts', 'foreign update has no effect');

-- B writes their own journal: the OWNER of the org must not see it either
select tests.login(:'b');
insert into public.journal_entries(body) values ('member private');
select tests.logout();
select tests.login(:'a');
select is((select count(*)::int from public.journal_entries), 1, 'org owner sees only own journal (not member''s)');
select tests.logout();

-- ---------- Ownership spoofing ----------
select tests.login(:'c');
insert into public.goals(id, owner_id, title) values ('22222222-0000-0000-0000-000000000001', :'a', 'spoofed');
select tests.logout();
select is((select owner_id from public.goals where id = '22222222-0000-0000-0000-000000000001'), :'c'::uuid,
          'owner_id is forced to the caller (cannot create rows for others)');

select tests.login(:'a');
insert into public.goals(id, title) values ('22222222-0000-0000-0000-000000000002', 'A goal');
select tests.logout();
select tests.login(:'c');
select throws_ok($$ insert into public.goal_milestones(goal_id, title) values ('22222222-0000-0000-0000-000000000002', 'x') $$,
                 '23503', null, 'cannot attach child rows to another user''s parent');
select tests.logout();

-- ---------- Organization isolation ----------
select tests.login(:'c');
select is((select count(*)::int from public.departments where org_id = :'org'), 0, 'outsider cannot see another org departments');
select is((select count(*)::int from public.org_members where org_id = :'org'), 0, 'outsider cannot see another org roster');
select throws_ok(format($$ insert into public.tasks(workspace, org_id, title) values ('work', %L, 'intrude') $$, :'org'),
                 '42501', null, 'outsider cannot create work tasks in another org');
select tests.logout();

-- ---------- Role escalation ----------
select tests.login(:'b');
select throws_ok(format($$ update public.org_members set role='owner' where org_id=%L and user_id=%L $$, :'org', :'b'),
                 '42501', null, 'manager cannot grant themselves owner');
select throws_ok(format($$ update public.org_members set status='suspended' where org_id=%L and user_id=%L $$, :'org', :'a'),
                 '42501', null, 'manager cannot suspend the owner');
select tests.logout();

-- ---------- Work tasks: assignment visibility + field governance ----------
select tests.create_user('tm@test.local', 'Tarek Team') as d \gset
select tests.create_user('viewer@test.local', 'Vera Viewer') as v \gset
select tests.login(:'a');
insert into public.org_members(org_id, user_id, role) values (:'org', :'d', 'team_member'), (:'org', :'v', 'viewer');
insert into public.tasks(id, workspace, org_id, title, assignee_id, due_date)
values ('33333333-0000-0000-0000-000000000001', 'work', :'org', 'Prepare pricing deck', :'d', current_date + 3),
       ('33333333-0000-0000-0000-000000000002', 'work', :'org', 'Secret board prep', null, current_date + 3);
select tests.logout();

select tests.login(:'d');
select is((select count(*)::int from public.tasks), 1, 'team member sees only the task assigned to them');
select lives_ok($$ update public.tasks set status='in_progress', actual_min=30 where id='33333333-0000-0000-0000-000000000001' $$,
                'assignee can update progress');
select throws_ok($$ update public.tasks set due_date = current_date + 30 where id='33333333-0000-0000-0000-000000000001' $$,
                 '42501', null, 'assignee cannot move the deadline');
select throws_ok($$ update public.tasks set status='completed' where id='33333333-0000-0000-0000-000000000001' $$,
                 '42501', null, 'assignee cannot self-complete; must submit for review');
select lives_ok($$ update public.tasks set status='under_review' where id='33333333-0000-0000-0000-000000000001' $$,
                'assignee submits for review');
select tests.logout();

select tests.login(:'a');
select ok(exists(select 1 from public.notifications where kind='review_requested'), 'creator notified that task is ready for review');
select lives_ok($$ update public.tasks set status='completed' where id='33333333-0000-0000-0000-000000000001' $$, 'manager approves completion');
select isnt((select completed_at from public.tasks where id='33333333-0000-0000-0000-000000000001'), null, 'completed_at stamped by server');
select tests.logout();

select tests.login(:'v');
select throws_ok(format($$ insert into public.tasks(workspace, org_id, title) values ('work', %L, 'viewer task') $$, :'org'),
                 '42501', null, 'viewer cannot create tasks');
select tests.logout();

-- ---------- Finance: never mix currencies ----------
select tests.login(:'a');
select throws_ok($$ insert into public.transactions(account_id, kind, category, amount_minor, currency)
                    values ('11111111-0000-0000-0000-000000000002', 'expense', 'food', 100, 'USD') $$,
                 '22023', null, 'transaction currency must match account currency');
select tests.logout();

-- ---------- Audit log is admin-only and personal data is not audited ----------
select tests.login(:'d');
select is((select count(*)::int from public.audit_logs where org_id = :'org'), 0, 'team member cannot read the org audit log');
select tests.logout();
select ok(not exists(select 1 from public.audit_logs where entity = 'journal_entries'), 'personal journal is never written to audit log');

-- ---------- Regression: INSERT ... RETURNING must pass SELECT policies (PostgREST / sync_push) ----------
select tests.login(:'a');
select lives_ok($$ with x as (insert into public.tasks(workspace, title) values ('personal','ret') returning id) select * from x $$, 'insert task returning');
select lives_ok(format($$ with x as (insert into public.projects(workspace, org_id, name) values ('work', %L, 'ret') returning id) select * from x $$, :'org'), 'insert project returning');
select lives_ok(format($$ with x as (insert into public.meetings(workspace, org_id, title, starts_at) values ('work', %L, 'ret', now()) returning id) select * from x $$, :'org'), 'insert meeting returning');
select lives_ok(format($$ with x as (insert into public.npd_projects(org_id, name) values (%L, 'ret') returning id) select * from x $$, :'org'), 'insert npd project returning');
select tests.logout();

select * from finish();
