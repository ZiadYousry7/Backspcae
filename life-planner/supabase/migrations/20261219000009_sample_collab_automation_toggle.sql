-- 1) Comments + files on NPD samples (visible to whoever can read the sample's NPD project).
alter table public.comments drop constraint if exists comments_entity_type_check;
alter table public.comments add constraint comments_entity_type_check
  check (entity_type in ('task','project','npd_project','meeting','npd_sample'));
alter table public.attachments drop constraint if exists attachments_entity_type_check;
alter table public.attachments add constraint attachments_entity_type_check
  check (entity_type in ('task','project','npd_project','meeting','npd_sample'));

create or replace function public.can_read_entity(p_type text, p_id uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return case p_type
    when 'task'        then public.can_read_task(p_id)
    when 'project'     then public.can_read_project(p_id)
    when 'npd_project' then public.can_read_npd(p_id)
    when 'meeting'     then public.can_read_meeting(p_id)
    when 'npd_sample'  then coalesce(public.can_read_npd((select project_id from public.npd_samples where id = p_id)), false)
    else false end;
end $$;

-- 2) The "meeting action items → follow-up tasks" automation honours its admin toggle
--    (personal meetings have no org → always on for the owner).
create or replace function public.tg_action_item_task() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.meetings; v_task uuid;
begin
  if new.task_id is not null then return new; end if;
  select * into m from public.meetings where id = new.meeting_id;
  if m.org_id is not null and not public.automation_enabled(m.org_id, 'meeting_action_items') then
    perform public.log_automation(m.org_id, 'meeting_action_items', 'meeting', m.id, 'skipped', '{"reason":"disabled"}');
    return new;
  end if;
  insert into public.tasks(owner_id, workspace, org_id, project_id, npd_project_id, title, description,
                           assignee_id, due_date, status, priority)
  values (coalesce(auth.uid(), new.owner_id), m.workspace, m.org_id, m.project_id, m.npd_project_id, new.title,
          'Follow-up from meeting: ' || m.title,
          case when m.workspace = 'personal' then null else new.responsible_id end,
          new.due_date, 'todo', 'medium')
  returning id into v_task;
  new.task_id := v_task;
  if m.org_id is not null then
    perform public.log_automation(m.org_id, 'meeting_action_items', 'task', v_task, 'success', jsonb_build_object('meeting_id', m.id));
  end if;
  return new;
end $$;
