select plan(11);

-- isolate from rows other suites/E2E runs left behind (rolled back with the test transaction)
update public.important_dates set deleted_at = now() where deleted_at is null;
update public.tasks set deleted_at = now() where deleted_at is null and due_date = current_date;
select tests.create_user('jobs@test.local', 'Jana Jobs') as a \gset
select tests.create_user('other@test.local', 'Omar Other') as b \gset

select tests.login(:'a');
insert into public.important_dates(id, name, date_type, event_date, year_known, reminder_days)
values ('44444444-0000-0000-0000-000000000001', 'Mom', 'birthday', (current_date + 7 - interval '40 years')::date, true, '{7,1,0}'),
       ('44444444-0000-0000-0000-000000000002', 'Wedding', 'anniversary', (current_date + 3 - interval '5 years')::date, true, '{7,1}');
insert into public.tasks(id, workspace, title, due_date) values ('44444444-0000-0000-0000-000000000003', 'personal', 'Pay rent', current_date);
select tests.logout();

-- only the reminder day that matches fires (7 days before Mom; Wedding is 3 days away, not in {7,1})
select is(public.run_date_reminders(), 1, 'one date reminder fires today');
select is((select title from public.notifications where entity_id = '44444444-0000-0000-0000-000000000001'), 'In 7 days: Mom', 'reminder title says days left');
select ok((select body from public.notifications where entity_id = '44444444-0000-0000-0000-000000000001') like 'Birthday · 40 years%', 'reminder body shows age');
select is(public.run_date_reminders(), 0, 'reminders are de-duplicated per day');
select is(public.run_date_reminders(current_date + 6), 1, 'day-before reminder fires on the right day');

select is(public.run_due_today_reminders(), 1, 'due-today reminder for own personal task');
select is(public.run_due_today_reminders(), 0, 'due-today reminder de-duplicated');
select is((select owner_id from public.notifications where entity_id = '44444444-0000-0000-0000-000000000003'), :'a'::uuid, 'reminder goes to task owner only');

select tests.login(:'b');
select is((select count(*)::int from public.notifications), 0, 'another user sees none of these reminders');
select tests.logout();

-- automation toggle honoured: meeting action items → follow-up task
select tests.org_of(:'a') as org \gset
select tests.login(:'a');
insert into public.meetings(id, workspace, org_id, title, starts_at) values ('44444444-0000-0000-0000-000000000010', 'work', :'org', 'Weekly', now());
insert into public.meeting_action_items(id, meeting_id, title) values ('44444444-0000-0000-0000-000000000011', '44444444-0000-0000-0000-000000000010', 'Send recap');
select ok((select task_id from public.meeting_action_items where id = '44444444-0000-0000-0000-000000000011') is not null, 'enabled automation creates follow-up task');
update public.automations set is_enabled = false where org_id = :'org' and kind = 'meeting_action_items';
insert into public.meeting_action_items(id, meeting_id, title) values ('44444444-0000-0000-0000-000000000012', '44444444-0000-0000-0000-000000000010', 'Book room');
select ok((select task_id from public.meeting_action_items where id = '44444444-0000-0000-0000-000000000012') is null, 'disabled automation creates no task');
select tests.logout();

select * from finish();
