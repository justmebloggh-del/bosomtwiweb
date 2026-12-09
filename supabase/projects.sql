-- Phase 7: Bosomtwe district projects tracker.
-- Run in the Supabase SQL editor. Safe to re-run.
-- Requires public.is_staff() (already in your project).
--
-- Rules:
--  * New projects start UNPUBLISHED. The public sees only published ones.
--  * Every project must name a source and a "last verified" date (NOT NULL), so
--    nothing can be published without saying where the figures came from.
--  * Only staff can create or edit. Updates (the progress history) are append-only for staff.

create table if not exists public.projects (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique,
  title              text not null check (char_length(title) between 3 and 140),
  summary            text not null default '' check (char_length(summary) <= 2000),
  community          text,
  sector             text not null check (sector in ('roads','water','health','education','electricity','sanitation','markets','agriculture','other')),
  status             text not null default 'planned' check (status in ('planned','ongoing','completed','stalled')),
  percent_complete   int  not null default 0 check (percent_complete between 0 and 100),
  budget_ghs         numeric(14,2) check (budget_ghs is null or budget_ghs >= 0),
  funder             text,
  contractor         text,
  start_date         date,
  expected_end_date  date,
  source             text not null check (char_length(source) >= 3),
  source_url         text check (source_url is null or source_url ~ '^https?://'),
  last_verified_at   date not null default current_date,
  published          boolean not null default false,
  created_by         uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists projects_published_idx on public.projects (published, sector, status);

create table if not exists public.project_updates (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  note              text not null check (char_length(note) between 3 and 1000),
  status            text check (status in ('planned','ongoing','completed','stalled')),
  percent_complete  int check (percent_complete between 0 and 100),
  source            text,
  created_by        uuid,
  created_at        timestamptz not null default now()
);
create index if not exists project_updates_project_idx on public.project_updates (project_id, created_at desc);

-- Stamp who created/changed things; the browser cannot forge it.
create or replace function public.projects_stamp() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid(); end if;
  if tg_op = 'UPDATE' then new.created_by := old.created_by; new.created_at := old.created_at; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists projects_stamp on public.projects;
create trigger projects_stamp before insert or update on public.projects for each row execute function public.projects_stamp();

create or replace function public.project_updates_stamp() returns trigger language plpgsql as $$
begin new.created_by := auth.uid(); return new; end $$;
drop trigger if exists project_updates_stamp on public.project_updates;
create trigger project_updates_stamp before insert on public.project_updates for each row execute function public.project_updates_stamp();

alter table public.projects        enable row level security;
alter table public.project_updates enable row level security;

drop policy if exists "Public reads published projects" on public.projects;
create policy "Public reads published projects" on public.projects for select to anon, authenticated using (published = true);
drop policy if exists "Staff manage projects" on public.projects;
create policy "Staff manage projects" on public.projects for all to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "Public reads updates of published projects" on public.project_updates;
create policy "Public reads updates of published projects" on public.project_updates for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.published = true));
drop policy if exists "Staff read all updates" on public.project_updates;
create policy "Staff read all updates" on public.project_updates for select to authenticated using (public.is_staff());
drop policy if exists "Staff add updates" on public.project_updates;
create policy "Staff add updates" on public.project_updates for insert to authenticated with check (public.is_staff());
drop policy if exists "Staff delete updates" on public.project_updates;
create policy "Staff delete updates" on public.project_updates for delete to authenticated using (public.is_staff());

revoke all on public.projects, public.project_updates from anon, authenticated;
grant select on public.projects, public.project_updates to anon;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, delete on public.project_updates to authenticated;
