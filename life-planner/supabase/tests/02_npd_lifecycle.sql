select plan(43);

select tests.create_user('owner@npd.local', 'Owner') as a \gset
select tests.create_user('manager@npd.local', 'Manager') as b \gset
select tests.create_user('rnd@npd.local', 'R&D Engineer') as r \gset
select tests.create_user('staff@npd.local', 'Staff') as d \gset
select tests.org_of(:'a') as org \gset

select tests.login(:'a');
insert into public.org_members(org_id, user_id, role, department_id) values
  (:'org', :'b', 'manager', tests.dept(:'org','MGT')),
  (:'org', :'r', 'department_collaborator', tests.dept(:'org','RND')),
  (:'org', :'d', 'team_member', tests.dept(:'org','SAL'));
select tests.logout();

-- ---------- Stage 1: idea submission ----------
select tests.login(:'d');
insert into public.npd_projects(id, org_id, name, expected_price_minor, est_cost_minor)
values ('44444444-0000-0000-0000-000000000001', :'org', 'Date Energy Bar', 2500, 1100);
select throws_ok($$ insert into public.npd_projects(org_id, name, stage) select org_id, 'skip', 5 from public.npd_projects limit 1 $$,
                 null, null, 'new NPD project cannot start beyond Stage 1');
select tests.logout();
select is((select count(*)::int from public.npd_stage_plan where project_id='44444444-0000-0000-0000-000000000001'), 10, 'timeline plan created for all 10 stages');
select ok(exists(select 1 from public.notifications where owner_id = :'a' and kind = 'npd_idea'), 'owner notified about new idea');

select tests.login(:'d');
select throws_ok($$ update public.npd_projects set stage = 2 where id='44444444-0000-0000-0000-000000000001' $$, '42501', null, 'idea submitter cannot move stages');
select tests.logout();
select is((select stage::int from public.npd_projects where id='44444444-0000-0000-0000-000000000001'), 1, 'staff cannot move stages');

\set P '''44444444-0000-0000-0000-000000000001'''
select tests.login(:'a');
select throws_ok($$ update public.npd_projects set stage = 3 where id='44444444-0000-0000-0000-000000000001' $$,
                 '42501', null, 'stages cannot be skipped');
select throws_ok($$ select public.npd_advance_stage('44444444-0000-0000-0000-000000000001') $$,
                 '23514', null, 'gate blocks Stage 1 exit until description/category set');
update public.npd_projects set description = 'High-protein date bar', category = 'Snacks' where id = :P;
select is(public.npd_advance_stage(:P), 2::smallint, 'Stage 1 → 2 after criteria met');

-- ---------- Stage 2: evaluation approvals ----------
select throws_ok($$ select public.npd_advance_stage('44444444-0000-0000-0000-000000000001') $$,
                 '23514', null, 'Stage 2 exit requires marketing + management approvals');
insert into public.npd_approval_requests(id, project_id, stage, requirement_id, department_id, title)
select ('55555555-0000-0000-0000-00000000000' || x.n)::uuid, :P, 2, q.id, q.department_id, q.label
  from public.npd_stage_requirements q
  join (values (1,'marketing_evaluation'),(2,'management_decision')) x(n, code) on x.code = q.code
 where q.org_id = :'org' and q.stage = 2;
select throws_ok($$ insert into public.npd_approval_decisions(request_id, decision) values ('55555555-0000-0000-0000-000000000001','approved') $$,
                 '42501', 'Self-approval is not allowed (enable it in organization settings)', 'self-approval blocked by default');
select throws_ok($$ update public.npd_approval_requests set status = 'approved' where id = '55555555-0000-0000-0000-000000000001' $$,
                 '42501', null, 'approval status cannot be written directly');
select tests.logout();

select tests.login(:'d');
select throws_ok($$ insert into public.npd_approval_decisions(request_id, decision) values ('55555555-0000-0000-0000-000000000002','approved') $$,
                 null, null, 'unauthorized user cannot approve');
select tests.logout();

select tests.login(:'b');
select throws_ok($$ insert into public.npd_approval_decisions(request_id, decision) values ('55555555-0000-0000-0000-000000000001','rejected') $$,
                 '23514', null, 'rejection requires a reason');
insert into public.npd_approval_decisions(id, request_id, decision, comments) values
  ('66666666-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000001', 'approved', 'Strong demand'),
  ('66666666-0000-0000-0000-000000000002', '55555555-0000-0000-0000-000000000002', 'approved', 'Go');
update public.npd_approval_decisions set decision='rejected' where id='66666666-0000-0000-0000-000000000001';
select is((select decision from public.npd_approval_decisions where id='66666666-0000-0000-0000-000000000001'), 'approved',
          'decisions are immutable (client update has no effect)');
select throws_ok($$ insert into public.npd_approval_decisions(request_id, decision, comments) values ('55555555-0000-0000-0000-000000000001','rejected','late change') $$,
                 '42501', null, 'a decided request cannot be decided again');
select tests.logout();
select throws_ok($$ delete from public.npd_approval_decisions where id='66666666-0000-0000-0000-000000000001' $$,
                 '42501', null, 'decisions are immutable even for the service role');

-- ---------- Stage 3: initiation ----------
select tests.login(:'a');
select is(public.npd_advance_stage(:P), 3::smallint, 'Stage 2 → 3 after both approvals');
select is((select count(*)::int from public.tasks where npd_project_id = :P and npd_stage = 3), 2, 'automation created initiation tasks');
select throws_ok($$ select public.npd_advance_stage('44444444-0000-0000-0000-000000000001') $$, '23514', null, 'Stage 3 needs code, owner, start date, departments');
update public.npd_projects set project_code = 'NPD-2026-001', project_owner_id = :'a', direct_manager_id = :'b',
       first_presentation_date = '2026-12-01' where id = :P;
insert into public.npd_project_departments(project_id, department_id) values (:P, tests.dept(:'org','RND')), (:P, tests.dept(:'org','QA'));
select is(public.npd_advance_stage(:P), 4::smallint, 'Stage 3 → 4');
select is((select official_start_date from public.npd_projects where id = :P), '2026-12-01'::date,
          'official start date defaults to first formal presentation');
select is(public.npd_advance_stage(:P), 5::smallint, 'Stage 4 → 5');
select tests.logout();

-- ---------- Stage 5: formulation + samples ----------
select tests.login(:'r');   -- R&D collaborator, department participates in the project
select ok(public.can_read_npd(:P), 'R&D department member can access the project');
insert into public.npd_formulations(id, project_id, version_no, name, batch_size, batch_unit)
values ('77777777-0000-0000-0000-000000000001', :P, 1, 'Base formula', 100, 'kg');
insert into public.npd_formulation_items(formulation_id, ingredient, quantity, unit, unit_cost_minor) values
  ('77777777-0000-0000-0000-000000000001', 'Date paste', 60, 'kg', 4000),
  ('77777777-0000-0000-0000-000000000001', 'Whey protein', 25, 'kg', 30000);
insert into public.npd_samples(id, project_id, sample_code, version_no, formulation_id, status)
values ('88888888-0000-0000-0000-000000000001', :P, 'S-001', 1, '77777777-0000-0000-0000-000000000001', 'submitted');
select throws_ok($$ update public.npd_samples set status='approved' where id='88888888-0000-0000-0000-000000000001' $$,
                 '42501', null, 'sample cannot be self-marked approved');
insert into public.npd_approval_requests(id, project_id, stage, department_id, subject_type, subject_id, title)
values ('55555555-0000-0000-0000-000000000010', :P, 5, tests.dept(:'org','QA'), 'sample', '88888888-0000-0000-0000-000000000001', 'Sample S-001 v1');
insert into public.npd_approval_requests(id, project_id, stage, department_id, subject_type, subject_id, title)
values ('55555555-0000-0000-0000-000000000011', :P, 7, tests.dept(:'org','RND'), 'formulation', '77777777-0000-0000-0000-000000000001', 'Final formula v1');
select tests.logout();
select ok(exists(select 1 from public.notifications where kind='sample_submitted'), 'reviewers notified on sample submission');

select tests.login(:'b');
insert into public.npd_approval_decisions(request_id, decision) values ('55555555-0000-0000-0000-000000000010', 'approved');
select tests.logout();
select is((select status from public.npd_samples where id='88888888-0000-0000-0000-000000000001'), 'approved', 'sample approved via decision');

select tests.login(:'a');
select is(public.npd_advance_stage(:P), 6::smallint, 'Stage 5 → 6 with an approved sample');
-- Stage 6: six department reviews
insert into public.npd_approval_requests(project_id, stage, requirement_id, department_id, title)
select :P, 6, id, department_id, label from public.npd_stage_requirements where org_id = :'org' and stage = 6;
select throws_ok($$ select public.npd_advance_stage('44444444-0000-0000-0000-000000000001') $$, '23514', null, 'Stage 6 exit blocked while reviews pending');
select tests.logout();
select tests.login(:'b');
insert into public.npd_approval_decisions(request_id, decision)
select id, 'approved' from public.npd_approval_requests where project_id = :P and stage = 6 and status = 'pending';
select tests.logout();
select tests.login(:'a');
select is(public.npd_advance_stage(:P), 7::smallint, 'Stage 6 → 7 after all departments approve');

-- ---------- Stage 7: final approval (formula + costing locked) ----------
insert into public.npd_costings(id, project_id, version_no, currency, output_qty, output_unit, selling_price_minor)
values ('99999999-0000-0000-0000-000000000001', :P, 1, 'EGP', 1000, 'unit', 2500);
insert into public.npd_costing_lines(costing_id, category, label, quantity, unit_cost_minor) values
  ('99999999-0000-0000-0000-000000000001', 'raw_material', 'Formula batch', 1, 990000),
  ('99999999-0000-0000-0000-000000000001', 'packaging', 'Wrappers', 1000, 120);
insert into public.npd_approval_requests(id, project_id, stage, department_id, subject_type, subject_id, title)
values ('55555555-0000-0000-0000-000000000012', :P, 7, tests.dept(:'org','FIN'), 'costing', '99999999-0000-0000-0000-000000000001', 'Costing v1');
insert into public.npd_approval_requests(project_id, stage, requirement_id, department_id, title)
select :P, 7, id, department_id, label from public.npd_stage_requirements where org_id = :'org' and stage = 7;
select tests.logout();
select tests.login(:'b');
insert into public.npd_approval_decisions(request_id, decision)
select id, 'approved' from public.npd_approval_requests where project_id = :P and stage = 7 and status = 'pending';
select tests.logout();

select tests.login(:'r');
select throws_ok($$ update public.npd_formulations set name = 'tweaked' where id='77777777-0000-0000-0000-000000000001' $$,
                 '42501', null, 'approved formulation is locked');
select throws_ok($$ insert into public.npd_formulation_items(formulation_id, ingredient, quantity, unit) values ('77777777-0000-0000-0000-000000000001','Sugar',1,'kg') $$,
                 '42501', null, 'approved formulation ingredients are locked');
select tests.logout();
select tests.login(:'a');
select throws_ok($$ update public.npd_costing_lines set unit_cost_minor = 1 where costing_id='99999999-0000-0000-0000-000000000001' $$,
                 '42501', null, 'approved costing lines are locked');
select is(public.npd_advance_stage(:P), 8::smallint, 'Stage 7 → 8 after all mandatory approvals');
select is((select count(*)::int from public.npd_checklist_items where project_id = :P and stage = 8), 4, 'Stage 8 readiness checklist instantiated');

-- ---------- Stage 8: commercial preparation ----------
select throws_ok($$ select public.npd_advance_stage('44444444-0000-0000-0000-000000000001') $$, '23514', null, 'Stage 8 requires codes, barcode, forecast, checklists');
update public.npd_projects set final_product_name = 'DateFuel Bar', product_code = 'DF-001', barcode = '6221234567890',
       launch_date = current_date where id = :P;
insert into public.npd_forecasts(id, project_id, period_start, period_end, quantity, unit, status)
values ('aaaaaaaa-0000-0000-0000-000000000001', :P, current_date, current_date + 90, 12000, 'unit', 'submitted');
insert into public.npd_approval_requests(project_id, stage, department_id, subject_type, subject_id, title)
values (:P, 8, tests.dept(:'org','SAL'), 'forecast', 'aaaaaaaa-0000-0000-0000-000000000001', 'Forecast Q1');
update public.npd_checklist_items set is_done = true where project_id = :P and stage = 8;
select tests.logout();
select tests.login(:'b');
insert into public.npd_approval_decisions(request_id, decision)
select id, 'approved' from public.npd_approval_requests where subject_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select tests.logout();
select tests.login(:'a');
select is(public.npd_advance_stage(:P), 9::smallint, 'Stage 8 → 9 (market launch)');
select is((select count(*)::int from public.npd_checklist_items where project_id = :P and stage = 9), 4, 'launch checklist created automatically');
select is(public.npd_advance_stage(:P), 10::smallint, 'Stage 9 → 10 after launch date');
select is((select status from public.npd_projects where id = :P), 'launched', 'project marked launched');
select throws_ok($$ select public.npd_advance_stage('44444444-0000-0000-0000-000000000001') $$, '42501', null, 'no stage beyond 10');
select is((select count(*)::int from public.npd_stage_history where project_id = :P), 10, 'complete, immutable stage history');
select tests.logout();

select throws_ok($$ update public.npd_stages set name = 'Renamed' where stage = 1 $$, '42501', null, 'stages cannot be renamed (even by service role)');
select throws_ok($$ delete from public.npd_stages where stage = 10 $$, '42501', null, 'stages cannot be deleted');

select * from finish();
