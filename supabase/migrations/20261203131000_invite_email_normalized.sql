-- Invite addresses are compared normalised (OpenProject 1491, 2026-12-03).
--
-- profiles.invite_email is plain text and was stored as typed, while GoTrue
-- stores auth.users.email lower-cased. handle_new_user step (a) compared them
-- with `=`, so a teacher who typed `Jan.Kowalski@…` invited a student whose
-- signup claimed nothing: the student got a fresh empty profile without a
-- role, and the teacher's lessons stayed on the orphaned shadow.
--
-- This file:
--   1. normalises invite_email on every write (trigger), whatever the writer;
--   2. compares case-insensitively in the claim, with an index for it;
--   3. normalises the existing values (lower(btrim())), except where two
--      profiles would end up with the same address: uq_profiles_invite_email
--      would refuse that, and choosing which one wins is a human decision. Those
--      rows are left as they are and counted in the NOTICE; nothing is deleted.
--
-- Rewrites rows (`update … set`): needs approval on production-db.

-- 1. Report and normalise existing values ----------------------------------------

do $$
declare
  v_unnormalised int;
  v_collision_rows int;
  v_email_overlap int;
  v_updated int;
begin
  select count(*) into v_unnormalised
    from public.profiles
   where invite_email is not null and invite_email <> lower(btrim(invite_email));

  select coalesce(sum(n), 0) into v_collision_rows
    from (select count(*) as n
            from public.profiles
           where invite_email is not null
           group by lower(btrim(invite_email))
          having count(*) > 1) groups;

  -- Not a constraint violation, but the claim (a) would then set `email` to an
  -- address another profile already holds; reported for a human to sort out.
  select count(*) into v_email_overlap
    from public.profiles s
    join public.profiles o
      on o.id <> s.id and o.email = lower(btrim(s.invite_email))::public.citext
   where s.invite_email is not null;

  update public.profiles set invite_email = lower(btrim(profiles.invite_email))
   where profiles.invite_email is not null
     and profiles.invite_email <> lower(btrim(profiles.invite_email))
     and not exists (select 1 from public.profiles o
                      where o.id <> profiles.id
                        and o.invite_email is not null
                        and lower(btrim(o.invite_email)) = lower(btrim(profiles.invite_email)));
  get diagnostics v_updated = row_count;

  raise notice 'invite_email normalisation: % not normalised, % normalised now, % rows in collision groups left as they are, % invite addresses also held as another profile''s email',
    v_unnormalised, v_updated, v_collision_rows, v_email_overlap;
end
$$;

-- 2. Normalise on every write -------------------------------------------------------

create or replace function public.normalize_profile_invite_email()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.invite_email is not null
     and (tg_op = 'INSERT' or new.invite_email is distinct from old.invite_email) then
    new.invite_email := lower(btrim(new.invite_email));
  end if;
  return new;
end;
$$;

revoke execute on function public.normalize_profile_invite_email() from public, anon, authenticated;

drop trigger if exists profiles_normalize_invite_email on public.profiles;
create trigger profiles_normalize_invite_email
  before insert or update of invite_email on public.profiles
  for each row execute function public.normalize_profile_invite_email();

-- 3. Case-insensitive claim -------------------------------------------------------------

create index if not exists ix_profiles_invite_email_lower
  on public.profiles (lower(invite_email)) where invite_email is not null;

-- Same function as 20260727110000, except step (a) compares lower(invite_email)
-- with lower(new.email).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text := nullif(new.raw_user_meta_data ->> 'first_name', '');
  v_last  text := nullif(new.raw_user_meta_data ->> 'last_name', '');
  v_full  text := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''),
                           nullif(trim(concat_ws(' ',
                             nullif(new.raw_user_meta_data ->> 'first_name', ''),
                             nullif(new.raw_user_meta_data ->> 'last_name', ''))), ''));
begin
  -- (a) Claim the shadow profile invited under this email (any letter case).
  --     The profile id stays stable, so every FK survives. Names: fill only
  --     where null. Newest shadow wins if several match.
  update public.profiles p
     set user_id      = new.id,
         email        = new.email,
         is_shadow    = false,
         invite_email = null,
         first_name   = coalesce(p.first_name, v_first),
         last_name    = coalesce(p.last_name, v_last),
         full_name    = coalesce(p.full_name, v_full)
   where p.id = (select s.id from public.profiles s
                  where lower(s.invite_email) = lower(new.email)
                    and s.is_shadow and s.user_id is null
                  order by s.created_at desc limit 1);
  if found then return new; end if;

  -- (b) Claim an unlinked profile that already carries this email directly
  --     (citext ignores case).
  update public.profiles p
     set user_id      = new.id,
         is_shadow    = false,
         invite_email = null,
         first_name   = coalesce(p.first_name, v_first),
         last_name    = coalesce(p.last_name, v_last),
         full_name    = coalesce(p.full_name, v_full)
   where p.email = new.email and p.user_id is null;
  if found then return new; end if;

  -- (c) Nothing to claim: mint a fresh profile.
  begin
    insert into public.profiles (user_id, email, first_name, last_name, full_name)
    values (new.id, new.email, v_first, v_last, v_full)
    on conflict (user_id) do nothing;
  exception when unique_violation then
    update public.profiles p
       set user_id      = new.id,
           is_shadow    = false,
           invite_email = null,
           first_name   = coalesce(p.first_name, v_first),
           last_name    = coalesce(p.last_name, v_last),
           full_name    = coalesce(p.full_name, v_full)
     where p.email = new.email and p.user_id is null;
    if not found then raise; end if;
  end;
  return new;
end;
$$;
