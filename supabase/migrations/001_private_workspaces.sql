-- Run in the Supabase SQL editor before enabling accounts.
create table public.agreements (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  document jsonb not null,
  updated_at timestamptz not null default now(),
  constraint document_matches_id check (document ->> 'id' = id::text),
  constraint valid_document check (
    jsonb_typeof(document) = 'object'
    and document ?& array['id', 'title', 'mode', 'parties', 'items', 'status', 'createdAt', 'updatedAt', 'hasAudio', 'audioPath', 'transcript', 'consentAt']
    and document ->> 'mode' in ('routine', 'vagree')
    and document ->> 'status' in ('draft', 'reviewed')
    and jsonb_typeof(document -> 'items') = 'array'
    and jsonb_typeof(document -> 'parties') = 'array'
    and octet_length(document::text) < 1000000
  ),
  constraint own_audio_path check (
    document ->> 'audioPath' is null
    or starts_with(document ->> 'audioPath', user_id::text || '/' || id::text || '/')
  )
);

create index agreements_owner_updated on public.agreements (user_id, updated_at desc);
alter table public.agreements enable row level security;
alter table public.agreements force row level security;
revoke all on public.agreements from anon;
grant select, insert, update, delete on public.agreements to authenticated;

create policy "Read own agreements" on public.agreements for select to authenticated
using (user_id = (select auth.uid()));
create policy "Create own agreements" on public.agreements for insert to authenticated
with check (user_id = (select auth.uid()));
create policy "Update own agreements" on public.agreements for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Delete own agreements" on public.agreements for delete to authenticated
using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agreement-audio', 'agreement-audio', false, 52428800,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg', 'application/octet-stream']);

create policy "Read own recordings" on storage.objects for select to authenticated
using (bucket_id = 'agreement-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Upload own recordings" on storage.objects for insert to authenticated
with check (bucket_id = 'agreement-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Delete own recordings" on storage.objects for delete to authenticated
using (bucket_id = 'agreement-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
