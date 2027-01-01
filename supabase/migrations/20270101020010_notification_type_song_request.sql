-- A notification type for a student's song request:
--   song_request_submitted -> the teachers who teach the student now
-- In-app only (the bell); no e-mail is sent for it.
--
-- In its own file: a new enum value cannot be used in the transaction that
-- adds it. Additive and idempotent.

alter type public.notification_type add value if not exists 'song_request_submitted';
