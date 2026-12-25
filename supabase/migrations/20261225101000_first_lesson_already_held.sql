-- 2026-12-25 · A first lesson held before the billing start still uses up the sale that pays for it (OpenProject #2719).
--
-- A teacher often sells the first lesson the day after it was held. The sale adds +1, but a lesson from before
-- billing_start_on takes no -1, so a package of four became five. The server now writes that -1 itself when the
-- first lesson is sold: an ordinary `lesson` entry that also names the sale (purchase_id). These two functions
-- keep such an entry although the lesson is older than the start; before, the next save of the settings or edit
-- of the lesson removed it. It still goes when the lesson is no longer held or changes hands.

create or replace function public.sync_lesson_credit_entry()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_start date;
begin
  select bs.billing_start_on into v_start
  from public.billing_settings bs
  where bs.teacher_id = new.teacher_id;

  if public.lesson_counts_toward_balance(new.status, new.deleted_at, new.scheduled_at, v_start)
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
        and new.status = 'COMPLETED'
        and new.deleted_at is null
        and e.teacher_id = new.teacher_id
        and e.student_id is not distinct from new.student_id
      );
  end if;

  return new;
end;
$$;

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
    and not public.lesson_counts_toward_balance(l.status, l.deleted_at, l.scheduled_at, v_start)
    and not (e.purchase_id is not null and l.status = 'COMPLETED' and l.deleted_at is null);

  insert into public.lesson_credit_entries (teacher_id, student_id, delta, reason, lesson_id)
  select l.teacher_id, l.student_id, -1, 'lesson', l.id
  from public.lessons l
  where l.teacher_id = p_teacher_id
    and l.student_id is not null
    and public.lesson_counts_toward_balance(l.status, l.deleted_at, l.scheduled_at, v_start)
  on conflict (lesson_id) where reason = 'lesson' do nothing;
end;
$$;

revoke all on function public.sync_lesson_credit_entry() from public, anon, authenticated;
revoke all on function public.rebuild_lesson_credit_entries(uuid) from public, anon, authenticated;
grant execute on function public.rebuild_lesson_credit_entries(uuid) to service_role;
