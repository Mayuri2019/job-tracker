-- Job Tracker schema.
-- Run in Supabase Dashboard → SQL Editor → New query → paste ALL of this → Run.
-- Safe to re-run any number of times.

-- ───────────────────────── Tables ─────────────────────────
-- (gen_random_uuid() is built into Postgres 13+, no extension needed)

create table if not exists public.stages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  position int not null default 0,
  color text not null default 'slate',
  created_at timestamptz not null default now()
);

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  file_path text not null,
  mime_type text,
  size_bytes bigint,
  resume_text text,
  created_at timestamptz not null default now()
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company text not null,
  job_title text not null,
  job_description text,
  job_url text,
  applied_date date,
  location text,
  work_mode text,
  recruiter_name text,
  recruiter_email text,
  recruiter_phone text,
  expected_salary text,
  resume_id uuid references public.resumes(id) on delete set null,
  resume_shared boolean not null default false,
  status text not null default 'Applied',
  follow_up_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  round text not null,
  scheduled_at timestamptz,
  interviewer text,
  meeting_link text,
  instructions text,
  status text not null default 'Scheduled',
  questions text,
  feedback text,
  next_action text,
  created_at timestamptz not null default now()
);

create table if not exists public.prep_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  round text not null,
  source text not null default 'manual',
  content jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.prep_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_id uuid not null references public.prep_plans(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  title text not null,
  priority text not null default 'Medium',
  status text not null default 'Not Started',
  due_date date,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists applications_user_idx on public.applications(user_id);
create index if not exists interviews_app_idx on public.interviews(application_id);
create index if not exists prep_topics_plan_idx on public.prep_topics(plan_id);

-- ───────────────────────── API access + Row Level Security ─────────────────────────
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.stages, public.resumes, public.applications,
  public.interviews, public.prep_plans, public.prep_topics
  to authenticated;

alter table public.stages       enable row level security;
alter table public.resumes      enable row level security;
alter table public.applications enable row level security;
alter table public.interviews   enable row level security;
alter table public.prep_plans   enable row level security;
alter table public.prep_topics  enable row level security;

drop policy if exists "own rows" on public.stages;
drop policy if exists "own rows" on public.resumes;
drop policy if exists "own rows" on public.applications;
drop policy if exists "own rows" on public.interviews;
drop policy if exists "own rows" on public.prep_plans;
drop policy if exists "own rows" on public.prep_topics;

create policy "own rows" on public.stages       for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.resumes      for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.applications for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.interviews   for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.prep_plans   for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.prep_topics  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────────────────── Private resume storage ─────────────────────────
insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', false)
on conflict (id) do update set public = false;

drop policy if exists "resume owner read"   on storage.objects;
drop policy if exists "resume owner insert" on storage.objects;
drop policy if exists "resume owner update" on storage.objects;
drop policy if exists "resume owner delete" on storage.objects;

create policy "resume owner read" on storage.objects for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "resume owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "resume owner update" on storage.objects for update to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "resume owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

-- Make the API see the new tables immediately
notify pgrst, 'reload schema';

-- Quick check: should list 6 tables
select table_name from information_schema.tables
where table_schema = 'public'
  and table_name in ('stages','resumes','applications','interviews','prep_plans','prep_topics')
order by table_name;
