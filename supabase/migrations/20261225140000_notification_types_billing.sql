-- Four notification types for billing (OpenProject #100):
--   payment_requested -> the payer, after a package is sold
--   payment_reminder  -> the payer, once, after the payment date
--   payment_received  -> the teacher, when a payment arrives through inFakt
--   credits_low       -> the student (and parent), when the paid lessons run out
--
-- In its own file: a new enum value cannot be used in the transaction that
-- adds it. Additive and idempotent.

alter type public.notification_type add value if not exists 'payment_requested';
alter type public.notification_type add value if not exists 'payment_reminder';
alter type public.notification_type add value if not exists 'payment_received';
alter type public.notification_type add value if not exists 'credits_low';
