-- Two notification types for questions under a theory chapter:
--   theory_question_asked     -> the course author, when a student asks
--   theory_question_answered  -> the student, when the question is answered
-- In-app only (the bell); no e-mail is sent for them.
--
-- In its own file: a new enum value cannot be used in the transaction that
-- adds it. Additive and idempotent.

alter type public.notification_type add value if not exists 'theory_question_asked';
alter type public.notification_type add value if not exists 'theory_question_answered';
