-- One more notification type for billing (OpenProject #4187):
--   package_expiring -> the student (and parent), before the last day of a paid package
--
-- In its own file: a new enum value cannot be used in the transaction that
-- adds it. Additive and idempotent.

alter type public.notification_type add value if not exists 'package_expiring';
