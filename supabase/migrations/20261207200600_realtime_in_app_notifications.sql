-- Realtime: the in-app notification bell listens for changes on
-- public.in_app_notifications (components/notifications/useNotifications.ts,
-- postgres_changes, filter profile_id=eq.<id>), but the table was never added
-- to the supabase_realtime publication, so no change event was ever delivered
-- and new notifications appeared only after a reload.
--
-- Additive and idempotent: the table is added only when the publication exists
-- and does not contain it yet. Realtime applies the table's RLS SELECT
-- policies to every subscriber, so a user receives only rows they may read
-- (in_app_notifications_select_own / _admin_all).
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'publication supabase_realtime not found, skipping';
    return;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'in_app_notifications'
  ) then
    alter publication supabase_realtime add table public.in_app_notifications;
  end if;
end
$$;
