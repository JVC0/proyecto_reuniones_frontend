-- Video meetings. The extracted audio keeps using "Docs".audio_path (the
-- transcription backend reads it); the original video goes in video_path.
-- Additive only: clients that don't know about video keep working.

alter table public."Docs" add column if not exists video_path text;

create index if not exists docs_video_path_idx
  on public."Docs" (video_path) where video_path is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'meeting-videos',
  'meeting-videos',
  false,
  52428800,
  array['video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do nothing;

create or replace function public.owns_video_object(p_path text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1 from storage.objects o
    where o.bucket_id = 'meeting-videos'
      and o.name = p_path
      and o.owner_id = (select auth.uid())::text
  );
$$;

create or replace function public.owns_doc_with_video(p_path text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1 from public."Docs" d
    where d.video_path = p_path and d.owner_id = (select auth.uid())
  );
$$;

revoke execute on function public.owns_video_object(text) from public, anon;
revoke execute on function public.owns_doc_with_video(text) from public, anon;
grant execute on function public.owns_video_object(text) to authenticated;
grant execute on function public.owns_doc_with_video(text) to authenticated;

create policy meeting_videos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'meeting-videos');

create policy meeting_videos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'meeting-videos'
    and (
      owner_id = (select auth.uid())::text
      -- "Docs" row level security applies here, so only visible meetings match.
      or exists (select 1 from public."Docs" d where d.video_path = objects.name)
    )
  );

create policy meeting_videos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'meeting-videos'
    and (owner_id = (select auth.uid())::text or public.owns_doc_with_video(name))
  );

-- Nobody can attach someone else's video to their own meeting.
alter policy docs_insert_owner on public."Docs"
  with check (
    owner_id = (select auth.uid())
    and (audio_path is null or public.owns_audio_object(audio_path))
    and (video_path is null or public.owns_video_object(video_path))
    and (
      workspace_id is null
      or public.workspace_role(workspace_id) = any (array['owner', 'editor'])
    )
  );

create or replace function public.guard_doc_sharing()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.owner_id is distinct from old.owner_id then
    raise exception 'The owner of a meeting cannot be changed.' using errcode = '42501';
  end if;
  if new.audio_path is distinct from old.audio_path then
    raise exception 'The audio of a meeting cannot be changed.' using errcode = '42501';
  end if;
  if new.video_path is distinct from old.video_path then
    raise exception 'The video of a meeting cannot be changed.' using errcode = '42501';
  end if;
  if new.workspace_id is distinct from old.workspace_id
     and old.owner_id is distinct from auth.uid()
     and not (new.workspace_id is null and public.workspace_role(old.workspace_id) = 'owner') then
    raise exception 'Only the owner of the meeting can change who it is shared with.'
      using errcode = '42501';
  end if;
  return new;
end $$;
