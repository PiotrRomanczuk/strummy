-- 2026-12-07 (renamed 2026-12-15 so it runs after dev's later migrations)
-- New tables and sequences in `public` start with no privileges for anon
-- and authenticated.
--
-- Why: the baseline (00000000000000_baseline.sql, last statements) carries the
-- platform's default privileges: every table or view that `postgres` (the role
-- migrate-db.sh applies migrations as) creates in `public` got select, insert,
-- update and delete for anon and authenticated on its own. A migration that
-- forgot `enable row level security`, or a view without `security_invoker`,
-- was then open to anyone holding the public anon key. After this file a
-- missing grant fails closed (42501 permission denied) instead of open.
--
-- What it does not touch:
--   - existing tables, views and sequences: default privileges only apply to
--     objects created afterwards, so every grant that exists today stays;
--   - service_role: keeps its default select, insert, update, delete on new
--     tables;
--   - functions: still EXECUTE to PUBLIC by default (Postgres built-in);
--     revoke per function, as the migrations already do;
--   - objects created by other roles (supabase_admin, …) and other schemas.
--
-- Sequences: the dev stack has no such entry for `postgres` in `public`, so
-- that line changes nothing there; the old cloud project had one granting all
-- to anon and authenticated (supabase/baseline/cloud_schema_2026-06-22.sql),
-- and on a database like that the line removes it.
--
-- How a migration grants from now on (as 20261203130000_teacher_student_links
-- and 20261206110000_song_week_projects already do):
--
--   create table if not exists public.t (…);
--   alter table public.t enable row level security;
--   revoke all on public.t from anon, authenticated;
--   grant select, insert, update, delete on public.t to authenticated;  -- only what the policies need
--   grant all on public.t to service_role;
--
-- The same for a new view. A table or view that is dropped and created again
-- starts with no grants: grant again in the same file. A `serial` column that
-- authenticated inserts into needs `grant usage on sequence` (identity
-- columns do not).
--
-- db-parity and migrations-replay compare `pg_dump --no-privileges`, so they do
-- not see this; lib/testing/rls/__tests__/default-privileges.rls.test.ts does.
-- Undo: alter default privileges for role postgres in schema public
--   grant select, insert, update, delete on tables to anon, authenticated;
-- Idempotent: revoking what is already revoked changes nothing.

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
