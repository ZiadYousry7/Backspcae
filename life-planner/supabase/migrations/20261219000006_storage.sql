-- =====================================================================
-- LIFE PLANNER 2.0 — 0006 STORAGE (secure file access)
-- Path convention: <uploader_uid>/<attachment_id>/<file name>
-- Read: uploader, or anyone who can read the attachment's parent entity.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 52428800)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create or replace function public.can_read_storage_object(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(p_name, '/', 1) = auth.uid()::text
      or exists (select 1 from public.attachments a
                  where a.storage_path = p_name and a.deleted_at is null
                    and public.can_read_entity(a.entity_type, a.entity_id))
$$;

create policy att_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and split_part(name, '/', 1) = auth.uid()::text);
create policy att_read on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.can_read_storage_object(name));
create policy att_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and split_part(name, '/', 1) = auth.uid()::text);

create policy av_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy av_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy av_read on storage.objects for select to authenticated using (bucket_id = 'avatars');
