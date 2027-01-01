-- audit_log: monthly partitions for 2027, and a function that keeps adding them.
--
-- The baseline ends at audit_log_2026_12. From 2027-01-01 rows would land in
-- audit_log_default, and a month can no longer be split off while the default
-- partition holds rows of it. Nothing called create_audit_log_partition, and
-- the partition it made had no row level security.
--
-- Who calls ensure_audit_partitions: the daily cron dispatcher
-- (lib/cron/audit-partitions.ts, production), and on the dev stack the pg_cron
-- job strummy-ensure-audit-partitions, which has been calling this name and
-- failing because the function did not exist.
--
-- Partitions are created here by explicit month, never by now(): a replay of
-- this file in a later year must build the same schema.
--
-- Additive, safe to re-run.

-- 1. One month ----------------------------------------------------------------
-- Security definer: whoever calls it (service_role, supabase_admin through
-- pg_cron), the partition belongs to postgres like the other ones.
-- timezone UTC: the month starts at 00:00 UTC whatever the session's zone is.

create or replace function public.create_audit_log_partition(year integer, month integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set timezone = 'UTC'
set lock_timeout = '5s'
as $$
declare
    partition_name text := format('audit_log_%s_%s', year, lpad(month::text, 2, '0'));
    month_start timestamptz := make_timestamptz(year, month, 1, 0, 0, 0);
    month_end timestamptz := month_start + interval '1 month';
begin
    if to_regclass(format('public.%I', partition_name)) is not null then
        return;
    end if;

    -- Built beside the table and attached when ready: attaching does not block
    -- reads or writes of audit_log's other partitions.
    execute format(
        'create table public.%I (like public.audit_log including defaults including constraints)',
        partition_name
    );
    execute format('alter table public.%I enable row level security', partition_name);
    execute format('revoke all on public.%I from public, anon, authenticated', partition_name);
    execute format(
        'grant select, insert, update, delete on public.%I to service_role',
        partition_name
    );

    -- Rows of this month already in the default partition make the attach fail,
    -- so they move first. The lock keeps new ones out until the attach.
    lock table public.audit_log_default in access exclusive mode;
    execute format(
        'with moved as (
             delete from public.audit_log_default
             where created_at >= %L and created_at < %L
             returning *
         )
         insert into public.%I select * from moved',
        month_start, month_end, partition_name
    );

    -- Creates the primary key, the indexes and the foreign key of audit_log.
    execute format(
        'alter table public.audit_log attach partition public.%I for values from (%L) to (%L)',
        partition_name, month_start, month_end
    );
end;
$$;

comment on function public.create_audit_log_partition(integer, integer) is
    'Creates one monthly partition of audit_log (RLS on, nothing for anon/authenticated) and moves that month''s rows out of audit_log_default. No-op when it exists.';

-- 2. This month and the next ones ---------------------------------------------

create or replace function public.ensure_audit_partitions(months_ahead integer default 6)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set timezone = 'UTC'
as $$
declare
    target timestamptz;
begin
    for i in 0..months_ahead loop
        target := date_trunc('month', now()) + make_interval(months => i);
        perform public.create_audit_log_partition(
            extract(year from target)::integer,
            extract(month from target)::integer
        );
    end loop;
end;
$$;

comment on function public.ensure_audit_partitions(integer) is
    'Creates the missing monthly partitions of audit_log from this month to months_ahead months on. Run daily by the cron dispatcher.';

revoke all on function public.create_audit_log_partition(integer, integer) from public, anon, authenticated;
revoke all on function public.ensure_audit_partitions(integer) from public, anon, authenticated;
grant execute on function public.create_audit_log_partition(integer, integer) to service_role;
grant execute on function public.ensure_audit_partitions(integer) to service_role;

-- 3. 2027 ---------------------------------------------------------------------

do $$
begin
    for m in 1..12 loop
        perform public.create_audit_log_partition(2027, m);
    end loop;
end;
$$;
