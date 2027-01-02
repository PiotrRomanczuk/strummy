---
created: 2026-07-18
updated: 2026-12-31
domain: Identity & Access
tables:
  [
    profiles,
    user_roles,
    user_preferences,
    user_settings,
    auth_events,
    auth_rate_limits,
    api_keys,
    user_history,
  ]
maturity: mixed
---

# Identity & Access

## Purpose

Everything about who a user is and what they may touch: the `profiles` row that every other
domain FKs into, the three-role RBAC model (Admin / Teacher / Student) enforced by RLS, the
shadow-student lifecycle (teacher-created profiles without auth accounts, claimed later via
invite), account security (lockout, rate limiting, auth audit trail), per-user settings and
onboarding preferences, and bearer-token API keys for external access.

Supersedes the former specs 04-users, 06-auth-shadow, and 10-profile-multirole (deleted
2026-07-18; recoverable via git history). Most of what those specs listed as unbuilt has since
shipped — this doc records the verified current state.

## Data model

| Table                   | Role                                                                                                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`              | Central identity row. `user_id` → `auth.users` (**null for shadows**). Role booleans + lifecycle + security columns.                                                                            |
| `user_roles`            | RBAC junction (`user_id`, `role` enum `admin\|teacher\|student`). Kept in sync **from** `profiles` booleans by trigger.                                                                         |
| `user_preferences`      | Onboarding answers: `goals[]`, `skill_level`, `learning_style[]`, `instrument_preference[]`.                                                                                                    |
| `user_settings`         | Per-user app settings: `theme`, `language` (en/pl/es/de/fr), `timezone`, `profile_visibility`, `show_email`, `show_last_seen`, `font_scheme`.                                                   |
| `auth_events`           | Auth audit stream — 20-value `auth_event_type` enum covering signup/signin/invite/shadow lifecycle, with `email_status`, `ip_address`, `metadata`.                                              |
| `auth_rate_limits`      | Attempt log (`identifier`, `operation`, `attempted_at`) behind the rate limits and the lockout.                                                                                                 |
| `api_keys`              | Bearer keys for the external API: `key_hash` (SHA-256 — plaintext never stored), `name`, `is_active`, `last_used_at`.                                                                           |
| `user_history`          | Trigger-written audit of profile changes (`created/updated/deleted/role_changed/status_changed`, jsonb before/after). `user_id` deliberately not FK-enforced — audit rows outlive their source. |
| `student_private_notes` | Teacher notes about a profile (the "Goals / notes" field), one row per profile. Read by an admin and the student's teachers; written only through `profiles.notes`, see below.                  |

Key `profiles` columns beyond the basics: role flags (`is_admin`/`is_teacher`/`is_student`,
synced to `user_roles`), `is_shadow` + `invite_email` (shadow lifecycle), `is_active`
("false disables login") + `deleted_at` (soft delete), `student_status` (default `archived`),
`failed_login_attempts` + `locked_until` (unused since 2027-01-01, see Lockout), `first_name`/`last_name` (+
`trg_sync_full_name` keeping `full_name` coherent), `parent_id` + `is_parent` (parent
concept — see Behavior), `deletion_requested_at`/`deletion_scheduled_for` (GDPR-style
deletion request), `onboarding_completed`, `sign_in_count`/`last_sign_in_at`.

Data export: `/api/exports/student/[id]` (`?format=pdf|xlsx|json`) gives the name, e-mail,
lessons with notes and active repertoire of one student. The student gets it in Settings (an
account that is also a teacher too), their teacher and an admin in the card's "More" menu.

`profiles.notes` stays writable but is always empty: `trg_profiles_move_private_notes`
moves any text written to it into `student_private_notes` (a blank value clears the
note). It does so only for a row that is saved, and only for an admin, a teacher of the
student (or one adding a new student) and the service role; others get 42501.

Row-level security hands the whole profile row to the student, their parent
(`profiles_select_parent`) and — for a teacher's own row — their students, so a teacher's
notes cannot live on it (#1096). Readers query `student_private_notes` directly.

Screens a student can open read a teacher through the view `teacher_cards` (id, name, e-mail,
colour, `is_teaching`; own teachers only, every card for an admin), never through `profiles`.
A parent gets id and name from `child_teacher_names()`; teachers do not see one another. The
policy `profiles_select_own_teacher` stays for one release and then goes.

Notable constraints/indexes: `ix_profiles_email_lower` (unique, case-insensitive),
`no_self_parent`, partial indexes on `invite_email`, `locked_until`,
`deletion_scheduled_for`, and `is_parent = true`. The `user_overview` and
`lesson_counts_*` views are `security_invoker`.

### Triggers & functions (behavioral one-liners)

- `sync_profile_roles` — flipping `is_admin/is_teacher/is_student` on `profiles` rewrites the matching `user_roles` rows; the booleans are the write surface, the junction is derived.
- `handle_new_user` — on `auth.users` insert, creates/claims the profile; matches `invite_email`/`email` against an existing shadow and calls `transfer_shadow_profile_references()` to migrate lessons/assignments/repertoire. **Post-baseline drift**: patched on live StrummyProd (migration `20260622210000`) to persist `first_name`/`last_name` from signup metadata.
- `claim_shadow_profile` / `transfer_shadow_profile_references` — **post-baseline drift**: exist on live StrummyProd, not in the 2026-06-22 baseline dump. Shadow → real account reference transfer (also invoked by `POST /api/admin/link-shadow-user`).
- `has_role(_role)` — RLS helper reading `user_roles`.
- `check_auth_rate_limit(identifier, operation, window_ms)` / `cleanup_auth_rate_limits()` — DB side of auth rate limiting.
- `track_user_changes` (→ `user_history`), `tr_audit_profiles` (→ legacy `audit_log`), `tr_notify_student_welcome`, `tr_initialize_notification_preferences` — profile insert/update side-effects.
- ~199 RLS policies overall; profiles shape: SELECT own-or-admin + teacher read; UPDATE self-or-admin; parent policies via `is_child_of_parent()` exist but the parent UX is unbuilt.

## Behavior & rules

- **RLS is the security boundary** (ADR-0001); app-layer checks are convenience. Mechanics: `docs/app-blueprint/reference/ARCHITECTURE.md` §Role-Based Access Control.
- **Multi-role is real**: a profile may hold several roles (the owner is Admin+Teacher). View selection is highest-role-wins with Teacher > Student > Admin precedence (`resolveActiveView`, `app/dashboard/page.tsx`), overridable via `?view=` gated on held roles. `is_development` is a flag, never a view. `is_parent` is a flag that adds a view: a parent who also holds a role gets "Parent" in the role switcher (`?view=parent`, the family dashboard); a parent-only account has no switcher and gets the family portal bar.
- **Shadow lifecycle**: teacher creates a shadow (`is_shadow=true`, `user_id=null`) via `/dashboard/users/new` or inline from the lesson form (see 02); the invite goes out by itself when the student's first lesson is paid (`lib/services/billing/first-lesson-invite.ts`, owner decision 2026-12-06; adding a student no longer sends it), or the teacher sets+sends it (`invite_email`, dedup 409 on collision, `shadow_invite_email_set`/`shadow_invite_sent` events); student signs up → `handle_new_user` claims the shadow and transfers references; `shadow_link_completed`/`shadow_link_failed` logged. Every student-bound email passes the deliverable-email chokepoint (`getDeliverableEmail`) — an un-invited shadow returns `null`, the send is skipped and logged, never mailed to a `shadow_*@placeholder.com` placeholder.
- **Soft delete, never hard**: `DELETE /api/users/[id]` sets `is_active=false` + `deleted_at` + auth ban; reactivation lifts both. The only remaining `profiles.delete()` paths are shadow-only cleanups in `app/dashboard/actions.ts` (orphan sweep + explicit shadow delete), which is intentional — shadows have no auth account to strand.
- **Lockout**: 5 wrong passwords within 30 minutes lock an address **for the IP they came from** (owner decision 2027-01-01); the same person signs in from anywhere else as usual. 20 within the same time from all IPs together lock the address everywhere (not the public demo accounts); the mailed reset link still works. Each one is an `auth_rate_limits` row (`operation = 'loginFailure'`, `lib/auth/account-lockout.ts`, consulted by `signIn`); the right password clears that place. The admin card lists accounts locked anywhere, and Unlock opens every place and writes an `audit_log` row naming the admin (`app/actions/admin/lockout.ts`).
- **Forgotten password**: `resetPassword` (`app/auth/actions.ts`) mails a link that carries the session in its fragment and opens `/reset-password` in any browser (since 2027-01-01). `<origin>/reset-password` belongs on the auth server's redirect allow-list; where it is missing the link lands on the site URL and `RecoveryLinkForwarder` takes it to the form. The browser remembers the id of that session (`lib/auth/recovery-link.ts`), so the mail opened again there goes back to the form; for anybody else a used link is an error.
- **Rate limiting**: dual-layer — in-memory `lib/auth/rate-limiter.ts` per identifier+operation, backed by the `check_auth_rate_limit` RPC over `auth_rate_limits`; a cleanup cron prunes rows. Details: `docs/app-blueprint/reference/ARCHITECTURE.md` §Rate Limiting.
- **No Google sign-in** (owner decision 2026-12-30, [ADR-0004](adr/2026-12-30-0004-better-auth-replaces-gotrue.md)): people sign in with e-mail and password only; the code has nothing that starts a Google sign-in and none will be added. The auth server's Google provider is still switched on in the stack configuration until it is switched off separately. The Google Calendar connection is a separate OAuth flow with its own callback `/api/oauth2/callback` (see 02) and stays.
- **Accounts and sessions are moving from GoTrue to better-auth** ([ADR-0004](adr/2026-12-30-0004-better-auth-replaces-gotrue.md)): account ids, RLS and every policy stay as they are; until the switch, everything in this document describes GoTrue.
- **MFA was removed by design** (spec 06 §6.4) — sign-in is single-step; do not reintroduce.
- **Who may get an account**: only somebody who was invited. The auth server takes no sign-ups (`[auth] enable_signup = false`, 2026-12-24: no self-registration, no one-time code for a new address), and it accepts an invite only for an address an unclaimed profile holds (`invite_email` or `email`), through the hook `hook_before_user_created` (migration `20261222210000`). An invite therefore needs the profile first: `inviteUser` creates it (`lib/services/expected-profile.ts`). `auth.admin.createUser` does not run the hook.
- **The teacher page**: `/for-teachers` (public) is where a teacher who has no account leaves contact details and asks for a 20-minute showing (`teacher_leads`, `app/actions/teacher-leads.ts`); `/sign-up` redirects there. `/pokaz` is the short address for phone calls: a 307 to `/for-teachers?source=telefon&lang=pl` (`app/pokaz/route.ts`), not in the sitemap.
- **Sign-in account page**: `/dashboard/users/[id]/account`, admin only, read-only: everything `readAccountRecord` in `lib/auth/accounts.ts` returns (`lib/services/auth-account-queries.ts`). Never read `auth.users` for it: the table also holds the password hash and one-time tokens.
- **Module registry**: `lib/config/modules.ts` maps every dashboard page and API route to a module; `NEXT_PUBLIC_ENABLED_MODULES` picks which run (unset = all). `proxy.ts` answers 404 for the rest.
- **API keys**: `Bearer gcrm_<token>` → SHA-256 hash lookup in `api_keys` (`lib/auth/api-auth.ts` `authenticateRequest`), used by external-API routes (e.g. `app/api/widget/admin`). Keys are per-user, revocable (`is_active`), plaintext shown once at creation.
- **Self-edit**: `PUT /api/users/profile` (self-only) accepts `first_name/last_name/full_name/phone/avatar_url/locale`; any other field is a 400, as is an empty body. `full_name` is kept as sent, or derived from first/last (the stored row supplies a missing half) — the settings form action stores it the same way (`lib/services/profile-self-name.ts`). The picture address rule follows the upload switch (`NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED`): own storage while uploading is on, any https address while it is off. Admin edit is the separate `PUT /api/users/[id]` (partial payload; flags never clobbered).
- **Parent accounts**: a teacher or admin links a parent to a student and invites them from the student page ("Parent or guardian" card, `app/actions/parent-link.ts`): an existing parent with that address is reused, otherwise a shadow profile (`is_parent`, `invite_email`) is created and claimed by the invite like any shadow. An address that belongs to a student or staff, or the student's own, is refused. An invited parent skips onboarding — `app/onboarding/page.tsx` sends a parent who is not also a student straight to the family dashboard, so they never see the role step. Cal.com bookings "for my child" create the same parent/child pair without an invite (#1091 follow-ups in #1094).

## UI surfaces

| Surface                                                                           | Route / component                                                                                                              | Maturity                 |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| Sign-in / sign-up / auth callback                                                 | `app/(auth)/*`, `components/auth/*`                                                                                            | mounted                  |
| Onboarding                                                                        | `/onboarding` (writes `user_preferences` via `app/actions/onboarding.ts`)                                                      | mounted                  |
| Users list (search/role/status/active filters, shadow badge, inline invite)       | `/dashboard/users` → `UsersList`                                                                                               | mounted (nav "Students") |
| Student detail (stats, repertoire, lessons, shadow badge, invite + delete-shadow) | `/dashboard/users/[id]` → `StudentDetail`                                                                                      | mounted                  |
| User edit (name, role flags, active toggle)                                       | `/dashboard/users/[id]/edit` → `UserEditForm` (admin-only)                                                                     | mounted                  |
| Create student (incl. shadow)                                                     | `/dashboard/users/new` → `CreateStudentForm`                                                                                   | mounted                  |
| Song import for a student                                                         | `/dashboard/users/[id]/import` → `student-import/SongImportForm`                                                               | mounted                  |
| Settings (self-edit name/phone/avatar-URL, role label)                            | `/dashboard/settings` → `Settings` + `IntegrationsSection` + `ApiKeyManager`                                                   | mounted                  |
| Profile page                                                                      | `/dashboard/profile` → redirect to `/dashboard/settings` (single self-edit surface)                                            | mounted (redirect)       |
| API key management                                                                | `ApiKeyManager` on settings; CRUD via `app/api/api-keys/*`                                                                     | mounted                  |
| Notification preferences                                                          | `/dashboard/settings/notifications` → `NotificationPreferences` (owned by 07)                                                  | mounted                  |
| `/dashboard/users/invite`                                                         | "Coming soon" stub — invite lives inline on list/detail instead                                                                | dormant stub             |
| Admin lockout visibility                                                          | `getLockedAccounts`/`unlockAccount` actions exist; **no component mounts them** (widget lost in the July dead-component purge) | unbuilt (actions built)  |
| `user_settings` panel (theme/language/timezone)                                   | `getUserSettings`/`saveUserSettings` in `app/actions/settings.ts`; **no UI consumer**                                          | unbuilt (actions built)  |
| Avatar upload                                                                     | Settings form takes a raw URL string; no storage-bucket upload                                                                 | unbuilt                  |
| Parent experience                                                                 | family dashboard (`/dashboard`, parent view), invite card on the student page                                                  | mounted                  |

## Gaps & planned work

_Shipped 2026-07-19: IDA-1 (`user_settings` retired) · IDA-2 (avatar upload via storage bucket) · IDA-3 (admin lockout widget mounted) · IDA-4 (`user_preferences` surfaced on student detail) · IDA-5 (`/dashboard/users/invite` stub deleted)._

## Test plan

- **RLS isolation (cross-role)**: `lib/testing/rls/__tests__/core-tables.rls.test.ts` and
  `tests/e2e/cross-role/access-control.spec.ts` — journeys C.\* in `reference/E2E_JOURNEYS.md`.
- **Auth/session**: `tests/e2e/auth/{role-login,sign-out,sign-up-complete}.spec.ts` (A1.1,
  A1.5, B1.\*). Uncovered per E2E_JOURNEYS: A1.3 password reset, A1.4 lockout.
- **Users management**: `tests/e2e/teacher/users-management.spec.ts` +
  `tests/e2e/teacher/student-onboarding.spec.ts` (A6.1–A6.3). Uncovered: A6.4 profile edit
  round-trip, A6.6 lockout/unlock (blocked on IDA-3), A6.7 role change.
- **API keys**: `tests/e2e/settings/api-keys.spec.ts` (B8.3 — spec exists; journey doc's ❌
  is stale).
- **Unit/integration**: `app/actions/api-keys.rls.test.ts`,
  `app/actions/__tests__/onboarding.test.ts`,
  `app/actions/admin/__tests__/lockout.test.ts`, `app/auth/actions.test.ts`
  (lockout + rate-limit branches), `lib/auth/rate-limiter.test.ts`, shadow-transfer DB test
  (`__tests__/database/shadow-user-linking.test.ts`).
- Gap acceptance tests are listed inline per gap; new RLS assertions belong in the
  `jest.config.rls.ts` suites (see `91-testing-strategy.md`).

## Open questions

1. ~~`user_settings` honor-or-drop~~ — **resolved 2026-07-18: retire** (see IDA-1).
2. **Account-deletion request flow**: `deletion_requested_at`/`deletion_scheduled_for` and
   `app/actions/account.ts` exist, but there is no cron that executes scheduled deletions (the
   daily `deletion-request-reminder` mail tells the admins which are due; an admin settles them) and
   no settings UI to request one. Is self-service deletion a launch requirement (GDPR posture
   for 5 invited students) or owner-mediated?
3. **`user_history`/`auth_events` read surface**: both are written faithfully and read almost
   nowhere (auth_events only for pending invites + cleanup). Does the admin need an audit
   view, or is psql-on-demand acceptable for a single-operator system? (Overlaps 10-admin.)
4. **Teacher visibility scope**: profiles RLS currently lets teachers read broadly rather
   than only "students they teach". With one teacher this is moot; decide before a second
   teacher ever onboards.

## References

- Schema: `supabase/baseline/cloud_schema_2026-06-22.sql` (tables §profiles/§user_\*, enum
  `auth_event_type`, functions `handle_new_user`, `sync_profile_roles`, `check_auth_rate_limit`)
- Drift: `claim_shadow_profile`, `transfer_shadow_profile_references`, patched
  `handle_new_user` — see `00-overview.md` §Schema truth
- Superseded specs 04-users / 06-auth-shadow / 10-profile-multirole (deleted; git history);
  ADR-0002 (shadow students)
- Auth/RLS/rate-limiter mechanics: `docs/app-blueprint/reference/ARCHITECTURE.md`
- Related domains: lessons create shadow inline (02), notifications chokepoint (07), admin
  observability (10)
