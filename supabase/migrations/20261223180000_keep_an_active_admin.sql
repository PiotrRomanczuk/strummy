-- The system always keeps at least one active admin (OpenProject #4086).
--
-- An active admin is a profile with is_admin and is_active, not soft-deleted
-- (deleted_at is null), linked to a sign-in account (user_id) that is neither
-- banned nor deleted. Roles live on profiles only: user_roles is retired and
-- nothing writes it.
--
-- A change after which no active admin is left is refused with SQLSTATE AL409
-- (PG_LAST_ACTIVE_ADMIN in lib/api/pg-error-codes.ts). Covered:
--   - UPDATE of profiles.is_admin / is_active / deleted_at / user_id;
--   - DELETE from profiles, including the cascade from auth.users
--     (auth.admin.deleteUser);
--   - a ban or soft delete of the sign-in account (auth.users).
-- is_last_active_admin(profile) gives the app the same answer before it
-- changes anything (both read an_active_admin_remains).
-- Not refused: inserting the first admin, any change to a profile that is not
-- an active admin, so a database with no admin yet keeps working.
--
-- Race safety: the check takes one transaction-scoped advisory lock and only
-- then looks at the other admins. Under READ COMMITTED (PostgREST, GoTrue) that
-- look takes a fresh snapshot, so of two admins demoting each other at once the
-- second waits for the first to commit and then sees it. Under REPEATABLE READ
-- or SERIALIZABLE the snapshot is older than the lock, so the rows are read
-- FOR SHARE: a row changed after the snapshot fails with a serialization error
-- instead of being counted. The triggers are AFTER ROW, so they see the final
-- state of the statement (a bulk UPDATE is judged as a whole).

-- The one definition of "an active admin remains" (other than p_except, when
-- given). Used by the trigger below and by is_last_active_admin, so the early
-- answer in the app and the database's refusal cannot disagree. Runs with the
-- rights of its definer callers; nobody calls it directly.
create or replace function public.an_active_admin_remains(p_except uuid)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  if current_setting('transaction_isolation') = 'read committed' then
    return exists (
      select 1
        from public.profiles p
        join auth.users u on u.id = p.user_id
       where p.is_admin and p.is_active and p.deleted_at is null
         and u.deleted_at is null
         and (u.banned_until is null or u.banned_until <= now())
         and p.id is distinct from p_except
    );
  end if;
  -- Same rows, read FOR SHARE (see "Race safety" above).
  perform 1
     from public.profiles p
     join auth.users u on u.id = p.user_id
    where p.is_admin and p.is_active and p.deleted_at is null
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
      and p.id is distinct from p_except
    limit 1
      for share of p, u;
  return found;
end;
$$;

revoke all on function public.an_active_admin_remains(uuid) from public, anon, authenticated, service_role;

-- One trigger function for both tables, so nothing new appears in the API
-- schema (a trigger function is not callable and not in database.types.ts).
create or replace function public.keep_an_active_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_schema = 'public' then
    -- profiles: a row that was an active admin and is not one any more (or is gone).
    if not (old.is_admin and old.is_active and old.deleted_at is null and old.user_id is not null) then
      return null;
    end if;
    if tg_op = 'UPDATE'
       and new.is_admin and new.is_active and new.deleted_at is null
       and new.user_id is not distinct from old.user_id then
      return null;
    end if;
  else
    -- auth.users: the account of an active admin is banned or soft-deleted. A
    -- hard delete cascades to profiles and is checked there.
    if not (
      (new.deleted_at is not null and old.deleted_at is null)
      or (new.banned_until is not null and new.banned_until > now()
          and (old.banned_until is null or old.banned_until <= now()))
    ) then
      return null;
    end if;
    if not exists (
      select 1 from public.profiles p
       where p.user_id = new.id and p.is_admin and p.is_active and p.deleted_at is null
    ) then
      return null;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.profiles:keep-an-active-admin'));

  if not public.an_active_admin_remains(null) then
    raise exception 'last_active_admin: at least one active admin must remain'
      using errcode = 'AL409',
            hint = 'Make another person an admin first.';
  end if;
  return null;
end;
$$;

drop trigger if exists trg_profiles_keep_an_active_admin on public.profiles;
create trigger trg_profiles_keep_an_active_admin
  after update of is_admin, is_active, deleted_at, user_id or delete on public.profiles
  for each row execute function public.keep_an_active_admin();

drop trigger if exists trg_auth_users_keep_an_active_admin on auth.users;
create trigger trg_auth_users_keep_an_active_admin
  after update of banned_until, deleted_at on auth.users
  for each row execute function public.keep_an_active_admin();

-- Fires only as a trigger, which needs no EXECUTE grant at fire time.
revoke all on function public.keep_an_active_admin() from public, anon, authenticated;

-- Whether p_profile_id is the only active admin, so removing it would be
-- refused. Answers the app before it changes anything (a sign-in ban, for
-- one). Callable by an admin (the admin API uses the signed-in session) and by
-- the service role (server actions use the admin client); anyone else gets
-- 42501, because the answer tells who the admins are.
create or replace function public.is_last_active_admin(p_profile_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and not public.is_admin() then
    raise exception 'is_last_active_admin: admins only' using errcode = '42501';
  end if;
  return public.an_active_admin_remains(null)
     and not public.an_active_admin_remains(p_profile_id);
end;
$$;

revoke all on function public.is_last_active_admin(uuid) from public, anon;
grant execute on function public.is_last_active_admin(uuid) to authenticated, service_role;
