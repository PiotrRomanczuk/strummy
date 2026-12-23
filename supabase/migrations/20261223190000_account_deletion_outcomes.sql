-- The record of a carried-out account-deletion request (OpenProject #1882).
--
-- anonymize_account (migration 20261223170000) returns the copies that live
-- outside this database (calendar events, bookings, the inFakt client,
-- transcripts at the recording provider, Drive files, the avatar file), and
-- the rows that held those ids are emptied by the same call. Until now that
-- list existed only in the admin's browser: a lost response lost it for good,
-- and nothing recorded which admin carried out which request, or when.
--
-- account_deletion_outcomes: one row per anonymised profile, written in the
-- SAME transaction as the anonymisation by carry_out_account_deletion below,
-- so the anonymisation and its record commit together or not at all.
--
-- What a row holds: the profile id (which is anonymised already), the admin's
-- profile id, when, the number of lessons cancelled, the outside ids and which
-- checklist items the admin has ticked. No name or e-mail. The outside ids
-- include the avatar file's URL, which is personal data: they are kept only
-- until the checklist is finished, so the admin can still find and remove
-- those copies by hand; finishing the checklist (finished_at) empties them
-- (CHECK below), and the rest of the row stays as the record of who carried
-- out the erasure and when. Once finished, the row may also be deleted
-- outright (service role) if the record is not wanted.
--
-- profile_id is `on delete restrict`: the anonymised profile is kept (its
-- lessons, assignments and billing stay, owner's decision), so deleting it
-- must not silently take its record along. Migration 20261223200000 refuses
-- deleting an anonymised profile from a signed-in session at all; the
-- service role deletes this row first when it really removes one (tests).
--
-- Who may do what:
--   * read: admins (policy), service role;
--   * insert: only carry_out_account_deletion (service role, definer);
--   * update: admins, and only checked_items, finished_at and
--     external_copies (column grant). Ticking a box is an ordinary admin edit
--     of an admin-only record, so the admin's own session does it and the
--     database decides who and which columns; no service-role client is
--     needed for it. The CHECKs keep the ticks to the known items and make
--     "finished" imply "outside ids gone";
--   * delete: nobody but the service role.
--
-- Additive: a new table, a new function, policies and the profile_id
-- constraint with the drop-then-create idiom.

create table if not exists public.account_deletion_outcomes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  carried_out_by uuid,
  carried_out_at timestamptz not null default now(),
  lessons_cancelled integer not null default 0,
  external_copies jsonb not null default '{}'::jsonb,
  checked_items text[] not null default '{}'::text[],
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_deletion_outcomes_profile_id_key unique (profile_id),
  constraint account_deletion_outcomes_profile_id_fkey
    foreign key (profile_id) references public.profiles (id) on delete restrict,
  constraint account_deletion_outcomes_carried_out_by_fkey
    foreign key (carried_out_by) references public.profiles (id) on delete set null,
  constraint account_deletion_outcomes_lessons_cancelled_check check (lessons_cancelled >= 0),
  constraint account_deletion_outcomes_external_copies_check
    check (jsonb_typeof(external_copies) = 'object'),
  constraint account_deletion_outcomes_checked_items_check
    check (checked_items <@ array['calendar', 'calcom', 'infakt', 'transcripts', 'drive',
                                  'avatar', 'emails']::text[]),
  constraint account_deletion_outcomes_finished_check
    check (finished_at is null or external_copies = '{}'::jsonb)
);

-- A database that got this table with the earlier `on delete cascade` ends
-- with restrict too; on a fresh one this replaces the constraint just made.
alter table public.account_deletion_outcomes
  drop constraint if exists account_deletion_outcomes_profile_id_fkey;
alter table public.account_deletion_outcomes
  add constraint account_deletion_outcomes_profile_id_fkey
    foreign key (profile_id) references public.profiles (id) on delete restrict;

create index if not exists ix_account_deletion_outcomes_carried_out_by
  on public.account_deletion_outcomes (carried_out_by);

drop trigger if exists trg_account_deletion_outcomes_set_updated_at
  on public.account_deletion_outcomes;
create trigger trg_account_deletion_outcomes_set_updated_at
  before update on public.account_deletion_outcomes
  for each row execute function public.set_updated_at();

alter table public.account_deletion_outcomes enable row level security;

revoke all on public.account_deletion_outcomes from public, anon, authenticated;
grant select on public.account_deletion_outcomes to authenticated;
grant update (checked_items, finished_at, external_copies)
  on public.account_deletion_outcomes to authenticated;
grant all on public.account_deletion_outcomes to service_role;

drop policy if exists account_deletion_outcomes_select_admin on public.account_deletion_outcomes;
create policy account_deletion_outcomes_select_admin on public.account_deletion_outcomes
  for select to authenticated
  using (public.is_admin());

drop policy if exists account_deletion_outcomes_update_admin on public.account_deletion_outcomes;
create policy account_deletion_outcomes_update_admin on public.account_deletion_outcomes
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

comment on table public.account_deletion_outcomes is
  'One row per carried-out account-deletion request: who, when, lessons cancelled, outside copies still to remove by hand and the admin''s ticks. See migration 20261223190000.';

-- ---------------------------------------------------------------------------
-- carry_out_account_deletion: anonymise and record, in one transaction
-- ---------------------------------------------------------------------------

-- p_admin_id is the profile id of the admin who asked; the server action
-- checks the role first and passes it, and the function checks it again (an
-- active, not deleted admin profile). Every refusal of anonymize_account
-- passes through unchanged. A repeat call (already_anonymized) returns the
-- stored row, so the checklist survives a lost response. A profile
-- anonymised before this table existed has no row: 'outcome' is null.
create or replace function public.carry_out_account_deletion(p_profile_id uuid, p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_result jsonb;
  v_row public.account_deletion_outcomes%rowtype;
begin
  if not exists (
    select 1 from public.profiles a
    where a.id = p_admin_id and a.is_admin and a.is_active and a.deleted_at is null
  ) then
    raise exception 'carry_out_account_deletion: not_an_admin' using errcode = 'P0001';
  end if;

  v_result := public.anonymize_account(p_profile_id);

  if v_result ->> 'status' = 'anonymized' then
    insert into public.account_deletion_outcomes
      (profile_id, carried_out_by, lessons_cancelled, external_copies)
    values (
      p_profile_id,
      p_admin_id,
      coalesce((v_result ->> 'lessons_cancelled')::int, 0),
      coalesce(v_result -> 'external_copies', '{}'::jsonb)
    )
    on conflict (profile_id) do nothing;
  end if;

  select * into v_row from public.account_deletion_outcomes where profile_id = p_profile_id;
  return jsonb_build_object(
    'profile_id', p_profile_id,
    'status', v_result ->> 'status',
    'outcome', case when v_row.id is null then null else to_jsonb(v_row) end
  );
end;
$$;

revoke all on function public.carry_out_account_deletion(uuid, uuid) from public, anon, authenticated;
grant execute on function public.carry_out_account_deletion(uuid, uuid) to service_role;

comment on function public.carry_out_account_deletion(uuid, uuid) is
  'Carries out an account-deletion request (anonymize_account) and records the outcome in account_deletion_outcomes, in one transaction. service_role only. See migration 20261223190000.';
