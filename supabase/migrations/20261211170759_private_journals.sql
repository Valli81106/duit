-- Private, append-only backups. Run once against the selected Supabase project.
create table public.journal_versions (
  owner_id uuid not null default auth.uid() references auth.users(id),
  id uuid not null,
  day date not null check (day >= date '2026-12-01'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default clock_timestamp(),
  primary key (owner_id,id)
);
create index journal_versions_latest on public.journal_versions(owner_id,day,created_at desc,id desc);
create table public.event_versions (
  owner_id uuid not null default auth.uid() references auth.users(id),
  id uuid not null,
  event_id text not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default clock_timestamp(),
  primary key(owner_id,id)
);
create index event_versions_latest on public.event_versions(owner_id,event_id,created_at desc,id desc);
create table public.app_state_versions (
  owner_id uuid not null default auth.uid() references auth.users(id),
  id uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(owner_id,id)
);
create index app_state_versions_latest on public.app_state_versions(owner_id,created_at desc,id desc);
revoke all on public.journal_versions,public.event_versions,public.app_state_versions from anon,authenticated;
alter table public.journal_versions enable row level security;
alter table public.event_versions enable row level security;
alter table public.app_state_versions enable row level security;
create policy journal_read_own on public.journal_versions for select to authenticated using (owner_id=(select auth.uid()));
create policy journal_append_own on public.journal_versions for insert to authenticated with check (owner_id=(select auth.uid()));
create policy event_read_own on public.event_versions for select to authenticated using (owner_id=(select auth.uid()));
create policy event_append_own on public.event_versions for insert to authenticated with check (owner_id=(select auth.uid()));
create policy app_state_read_own on public.app_state_versions for select to authenticated using (owner_id=(select auth.uid()));
create policy app_state_append_own on public.app_state_versions for insert to authenticated with check (owner_id=(select auth.uid()));
-- No update/delete policies: edits produce new versions rather than destroying backups.
create view public.journal_latest with (security_invoker=true) as
select distinct on (owner_id,day) * from public.journal_versions order by owner_id,day,created_at desc,id desc;
create view public.event_latest with (security_invoker=true) as
select distinct on (owner_id,event_id) * from public.event_versions order by owner_id,event_id,created_at desc,id desc;
grant select,insert on public.journal_versions,public.event_versions,public.app_state_versions to authenticated;
revoke all on public.journal_latest,public.event_latest from anon,authenticated;
grant select on public.journal_latest,public.event_latest to authenticated;
revoke all on public.journal_versions,public.event_versions,public.app_state_versions from anon;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('journal-photos','journal-photos',false,26214400,array['image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif','image/avif'])
on conflict(id) do nothing;
create policy journal_photos_read_own on storage.objects for select to authenticated
using(bucket_id='journal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy journal_photos_append_own on storage.objects for insert to authenticated
with check(bucket_id='journal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
-- Object names are immutable UUIDs. No public access, overwrites, or client deletes.
