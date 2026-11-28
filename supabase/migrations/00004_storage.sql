-- Private storage bucket for issue media
insert into storage.buckets (id, name, public)
values ('issue-media', 'issue-media', false)
on conflict (id) do nothing;

-- Authenticated users may upload only into a folder named with their own user id
create policy "issue_media_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'issue-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Read access follows the media table rules (signed URLs)
create policy "issue_media_select_policy"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'issue-media'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1
        from public.media m
        where m.storage_path = name
          and public.issue_is_non_individual(m.issue_id)
      )
    )
  );
