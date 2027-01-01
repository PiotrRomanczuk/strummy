-- 2026-12-25 · A family sees where to send a transfer (OpenProject #100).
--
-- The teacher writes the account details once, in Settings → Płatności. billing_settings stays readable to the
-- teacher only; the function below hands out this one text, and only to a student (or the parent) who has an
-- unpaid package from that teacher.
alter table public.billing_settings
  add column if not exists transfer_instructions text;

alter table public.billing_settings drop constraint if exists billing_settings_transfer_instructions_check;
alter table public.billing_settings
  add constraint billing_settings_transfer_instructions_check
  check (transfer_instructions is null or char_length(transfer_instructions) between 1 and 500);

comment on column public.billing_settings.transfer_instructions is
  'Where and how to pay by transfer, as the family reads it. Null: the teacher tells them in person.';

create or replace function public.transfer_instructions_for(p_student_id uuid)
returns table (teacher_id uuid, instructions text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.teacher_id, s.transfer_instructions
  from public.billing_settings s
  where s.transfer_instructions is not null
    and (p_student_id = public.current_profile_id() or public.is_child_of_parent(p_student_id))
    and exists (
      select 1
      from public.package_purchases pp
      where pp.teacher_id = s.teacher_id
        and pp.student_id = p_student_id
        and pp.status = 'pending'
    );
$$;

revoke all on function public.transfer_instructions_for(uuid) from public, anon;
grant execute on function public.transfer_instructions_for(uuid) to authenticated;
