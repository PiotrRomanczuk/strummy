-- A notification type for the teacher: a Cal.com booking added a student who
-- looks like one they already teach (the same name or phone number). In the app
-- only (the bell); nothing is merged and no e-mail is sent.
--
-- In its own file: a new enum value cannot be used in the transaction that
-- adds it. Additive and idempotent.

alter type public.notification_type add value if not exists 'possible_duplicate_student';
