-- 2026-12-25 · The first lesson is sold on its own, so a package counts from the second one (OpenProject #2719).
--
-- A first-lesson sale is a sale of one lesson: paying it adds +1, holding the lesson takes −1, and the package
-- the student buys next stays whole. The trigger that charges held lessons does not change.
alter table public.package_purchases
  add column if not exists kind text not null default 'package';

alter table public.package_purchases drop constraint if exists package_purchases_kind_check;
alter table public.package_purchases
  add constraint package_purchases_kind_check check (kind = any (array['package', 'first_lesson']));

comment on column public.package_purchases.kind is
  'package: from the price list · first_lesson: the separately paid first lesson, priced by billing_settings.first_lesson_price_cents.';

-- One first lesson per student and teacher; a withdrawn sale can be issued again.
create unique index if not exists package_purchases_first_lesson_once_idx
  on public.package_purchases (teacher_id, student_id)
  where kind = 'first_lesson' and status <> 'cancelled';

alter table public.billing_settings
  add column if not exists first_lesson_price_cents integer;

alter table public.billing_settings drop constraint if exists billing_settings_first_lesson_price_check;
alter table public.billing_settings
  add constraint billing_settings_first_lesson_price_check
  check (first_lesson_price_cents is null or first_lesson_price_cents >= 0);

comment on column public.billing_settings.first_lesson_price_cents is
  'Price of the separately paid first lesson, in grosze. Null: the teacher does not sell it on its own.';
