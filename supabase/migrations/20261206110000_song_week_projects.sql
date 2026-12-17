-- Song-week project (OpenProject #2667): the one song the owner prepares completely in a given week.
-- Separate from song_of_the_week, which is the pick students see — a finished project may be published there.
--
--   week_start    the Monday of the week (Europe/Warsaw, set by the app)
--   completed_at  when the owner finished it; an unfinished project stays open until finished or abandoned
--                 (abandoning deletes the row)
--   published_at  when it was published to students as the song of the week
--
-- Admin only, own rows (RLS). Teachers, students and parents have no access. Additive: a new table.

create table if not exists public.song_week_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade default public.current_profile_id(),
  song_id uuid not null references public.songs (id) on delete cascade,
  week_start date not null,
  completed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint song_week_projects_week_is_monday check (extract(isodow from week_start) = 1),
  constraint song_week_projects_one_per_week unique (owner_id, week_start)
);

create unique index if not exists uq_song_week_projects_one_open
  on public.song_week_projects (owner_id) where completed_at is null;
create index if not exists idx_song_week_projects_song_id on public.song_week_projects (song_id);

drop trigger if exists trg_song_week_projects_set_updated_at on public.song_week_projects;
create trigger trg_song_week_projects_set_updated_at
  before update on public.song_week_projects
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.song_week_projects to authenticated;
revoke all on public.song_week_projects from anon;
grant all on public.song_week_projects to service_role;

alter table public.song_week_projects enable row level security;

drop policy if exists song_week_projects_admin_own on public.song_week_projects;
create policy song_week_projects_admin_own on public.song_week_projects
  for all
  to authenticated
  using (public.is_admin() and owner_id = public.current_profile_id())
  with check (public.is_admin() and owner_id = public.current_profile_id());
