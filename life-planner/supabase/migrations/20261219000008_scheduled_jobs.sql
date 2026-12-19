-- Scheduled server jobs: important-date reminders + daily wrapper scheduled with pg_cron.
-- Reminders are created server-side so they arrive even when no device is open.

create or replace function public.run_date_reminders(p_on date default current_date) returns int
language plpgsql security definer set search_path = public as $$
declare d record; n int := 0; v_next date; v_days int; v_years int;
begin
  for d in select * from public.important_dates where deleted_at is null loop
    -- next annual occurrence on/after p_on (29 Feb → 28 Feb in non-leap years)
    v_next := make_date(extract(year from p_on)::int, extract(month from d.event_date)::int,
                        least(extract(day from d.event_date)::int,
                              extract(day from (date_trunc('month', make_date(extract(year from p_on)::int, extract(month from d.event_date)::int, 1)) + interval '1 month - 1 day'))::int));
    if v_next < p_on then
      v_next := make_date(extract(year from p_on)::int + 1, extract(month from d.event_date)::int,
                          least(extract(day from d.event_date)::int,
                                extract(day from (date_trunc('month', make_date(extract(year from p_on)::int + 1, extract(month from d.event_date)::int, 1)) + interval '1 month - 1 day'))::int));
    end if;
    v_days := v_next - p_on;
    continue when not (v_days = any(d.reminder_days));
    continue when exists (select 1 from public.notifications x where x.owner_id = d.owner_id and x.entity_id = d.id
                           and x.kind = 'date_reminder' and x.created_at::date = p_on);
    v_years := extract(year from v_next)::int - extract(year from d.event_date)::int;
    perform public.notify(d.owner_id, null, 'date_reminder',
      case when v_days = 0 then 'Today: ' else 'In ' || v_days || ' day' || case when v_days = 1 then '' else 's' end || ': ' end || d.name,
      initcap(replace(d.date_type, '_', ' ')) || case when d.year_known and v_years > 0 then ' · ' || v_years || ' years' else '' end
        || ' · ' || to_char(v_next, 'Dy DD Mon YYYY'),
      'important_date', d.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.run_date_reminders(date) from public, anon, authenticated;

-- Personal + work tasks due today → reminder to the person responsible (once per day)
create or replace function public.run_due_today_reminders(p_on date default current_date) returns int
language plpgsql security definer set search_path = public as $$
declare t record; n int := 0;
begin
  for t in select * from public.tasks where deleted_at is null and due_date = p_on and parent_task_id is null
              and status not in ('completed','cancelled') loop
    continue when exists (select 1 from public.notifications x where x.entity_id = t.id and x.kind = 'task_due_today'
                           and x.created_at::date = p_on);
    perform public.notify(coalesce(t.assignee_id, t.owner_id), t.org_id, 'task_due_today', 'Due today: ' || t.title, null, 'task', t.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.run_due_today_reminders(date) from public, anon, authenticated;

create or replace function public.run_daily_jobs() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return jsonb_build_object(
    'overdue', public.run_overdue_sweep(),
    'escalations', public.run_approval_escalations(),
    'date_reminders', public.run_date_reminders(),
    'due_today', public.run_due_today_reminders());
end $$;
revoke execute on function public.run_daily_jobs() from public, anon, authenticated;

-- Schedule with pg_cron where available (Supabase: Database → Extensions → pg_cron).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('life-planner-daily', '15 5 * * *', 'select public.run_daily_jobs()');
  perform cron.schedule('life-planner-escalations', '0 * * * *', 'select public.run_approval_escalations()');
exception when others then
  raise notice 'pg_cron not available (%). Call public.run_daily_jobs() from an external scheduler.', sqlerrm;
end $$;
