-- Migration: queue the student welcome after onboarding, not with the invite
-- ============================================================================
-- Date: 2026-12-03. OpenProject 1497 (onboarding P8/P9).
--
-- tr_notify_student_welcome (last defined in 20260731143000) queued
-- `student_welcome` on every student INSERT and when a shadow profile was
-- claimed — i.e. the moment the invite was accepted, before the student had a
-- password, often in the same minute as the invite itself. Its template data
-- also carried 'Your Teacher' as a fake name and a loginLink built from
-- app.base_url, which is set on no stack, so it fell back to
-- https://example.com/dashboard.
--
-- Now: the welcome is queued once, when a student profile with a sign-in
-- account completes onboarding (onboarding_completed goes to true — the
-- wizard's save, app/actions/onboarding.ts). The trigger stays the single
-- queueing point, so no code path can complete onboarding without it.
-- Template data holds only real values; the link is built by the app from its
-- own URL at send time (lib/email/templates/student-welcome.ts).
--
-- Same trigger, same function name: CREATE OR REPLACE only, nothing dropped.
-- search_path is pinned again because CREATE OR REPLACE resets proconfig
-- (20261030120000_pin_security_definer_search_path.sql).
-- ============================================================================

create or replace function public.tr_notify_student_welcome()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
DECLARE
    v_teacher_name TEXT;
BEGIN
    -- Only the onboarding transition of a real (signed-in) student.
    IF TG_OP <> 'UPDATE' THEN
        RETURN NEW;
    END IF;
    IF NEW.is_student IS NOT TRUE OR NEW.is_shadow IS TRUE OR NEW.user_id IS NULL THEN
        RETURN NEW;
    END IF;
    IF NEW.onboarding_completed IS NOT TRUE OR OLD.onboarding_completed IS TRUE THEN
        RETURN NEW;
    END IF;

    -- Once per profile: an earlier welcome (queued by the old trigger, or a
    -- re-run of onboarding after a reset) is enough.
    IF EXISTS (
        SELECT 1 FROM notification_queue nq
        WHERE nq.notification_type = 'student_welcome'
          AND nq.recipient_profile_id = NEW.id
          AND nq.status <> 'cancelled'
    ) THEN
        RETURN NEW;
    END IF;

    -- The teacher of the student's earliest lesson, if any. No placeholder:
    -- the email omits the teacher when this is null.
    SELECT p.full_name INTO v_teacher_name
    FROM lessons l
    JOIN profiles p ON p.id = l.teacher_id
    WHERE l.student_id = NEW.id
      AND l.deleted_at IS NULL
      AND nullif(btrim(p.full_name), '') IS NOT NULL
    ORDER BY l.scheduled_at ASC
    LIMIT 1;

    INSERT INTO notification_queue (
        notification_type,
        recipient_profile_id,
        template_data,
        scheduled_for,
        priority,
        entity_type,
        entity_id
    ) VALUES (
        'student_welcome',
        NEW.id,
        jsonb_strip_nulls(jsonb_build_object(
            'studentName', nullif(btrim(NEW.full_name), ''),
            'teacherName', v_teacher_name
        )),
        now(),
        7,
        'profile',
        NEW.id
    );

    RETURN NEW;
END;
$function$;

comment on function public.tr_notify_student_welcome() is
  'Queues student_welcome once, when a signed-in student completes onboarding (20261203135000).';
