-- 2026-12-25 · A lesson that did not take place can still be charged (OpenProject #4186).
--
-- The teacher decides (owner decision 2026-12-06): "did not take place, count it" cancels the lesson and marks
-- it, and the ledger takes the same -1 as for a held one. Without the mark a cancelled lesson costs nothing, as
-- before. The mark belongs to the cancellation: it goes when the lesson is no longer cancelled.
alter table public.lessons
  add column if not exists absence_billable boolean not null default false;

comment on column public.lessons.absence_billable is
  'Cancelled, but charged like a held lesson: the teacher said so when confirming attendance. Only with status CANCELLED.';

create or replace function public.clear_absence_billable()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  new.absence_billable := false;
  return new;
end;
$$;

revoke all on function public.clear_absence_billable() from public, anon, authenticated;

drop trigger if exists trg_lessons_clear_absence_billable on public.lessons;
create trigger trg_lessons_clear_absence_billable
  before insert or update of status, absence_billable
  on public.lessons
  for each row
  when (new.absence_billable and new.status is distinct from 'CANCELLED')
  execute function public.clear_absence_billable();

-- The status the balance sees: a charged absence counts as a held lesson.
create or replace function public.lesson_billing_status(p_status public.lesson_status, p_absence_billable boolean)
returns public.lesson_status
language sql
immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select case when p_status = 'CANCELLED' and p_absence_billable then 'COMPLETED'::public.lesson_status
              else p_status end;
$$;

-- As in 20261225101000, with lesson_billing_status() in place of the bare status.
create or replace function public.sync_lesson_credit_entry()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_start date;
  v_status public.lesson_status := public.lesson_billing_status(new.status, new.absence_billable);
begin
  select bs.billing_start_on into v_start
  from public.billing_settings bs
  where bs.teacher_id = new.teacher_id;

  if public.lesson_counts_toward_balance(v_status, new.deleted_at, new.scheduled_at, v_start)
     and new.student_id is not null then
    insert into public.lesson_credit_entries (teacher_id, student_id, delta, reason, lesson_id)
    values (new.teacher_id, new.student_id, -1, 'lesson', new.id)
    on conflict (lesson_id) where reason = 'lesson'
    do update set teacher_id = excluded.teacher_id, student_id = excluded.student_id;
  else
    delete from public.lesson_credit_entries e
    where e.lesson_id = new.id
      and e.reason = 'lesson'
      and not (
        e.purchase_id is not null
        and v_status = 'COMPLETED'
        and new.deleted_at is null
        and e.teacher_id = new.teacher_id
        and e.student_id is not distinct from new.student_id
      );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_lessons_sync_credit_entry on public.lessons;
create trigger trg_lessons_sync_credit_entry
  after insert or update of status, deleted_at, scheduled_at, student_id, teacher_id, absence_billable
  on public.lessons
  for each row execute function public.sync_lesson_credit_entry();

create or replace function public.rebuild_lesson_credit_entries(p_teacher_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_start date;
begin
  select bs.billing_start_on into v_start
  from public.billing_settings bs
  where bs.teacher_id = p_teacher_id;

  delete from public.lesson_credit_entries e
  using public.lessons l
  where e.reason = 'lesson'
    and e.lesson_id = l.id
    and l.teacher_id = p_teacher_id
    and not public.lesson_counts_toward_balance(
      public.lesson_billing_status(l.status, l.absence_billable), l.deleted_at, l.scheduled_at, v_start)
    and not (
      e.purchase_id is not null
      and public.lesson_billing_status(l.status, l.absence_billable) = 'COMPLETED'
      and l.deleted_at is null
    );

  insert into public.lesson_credit_entries (teacher_id, student_id, delta, reason, lesson_id)
  select l.teacher_id, l.student_id, -1, 'lesson', l.id
  from public.lessons l
  where l.teacher_id = p_teacher_id
    and l.student_id is not null
    and public.lesson_counts_toward_balance(
      public.lesson_billing_status(l.status, l.absence_billable), l.deleted_at, l.scheduled_at, v_start)
  on conflict (lesson_id) where reason = 'lesson' do nothing;
end;
$$;

revoke all on function public.sync_lesson_credit_entry() from public, anon, authenticated;
revoke all on function public.rebuild_lesson_credit_entries(uuid) from public, anon, authenticated;
grant execute on function public.rebuild_lesson_credit_entries(uuid) to service_role;
