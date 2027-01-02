---
created: 2026-12-28
updated: 2026-12-28
---

# Which test covers which core function

One row per core function of the app ("Rdzeń" in the owner's feature map; the number is its
OpenProject id) and the test that proves it works. **100 % here means: every core function has a
test of its main path and of who may use it.** Edge cases, copy and layout belong to unit tests
(`.claude/rules/playwright-testing.md`, at most 10 E2E tests per feature).

The table says where to look, not whether it is green: for that, read the last CI run.
`F03.4` is a step of `flows/`; other paths are relative to `tests/` (E2E) or to the repo root
(Jest). `lib/testing/ci/e2e-coverage-table.unit.test.ts` fails when a file or a step named here is
gone, so a renamed spec takes its row with it. A new core function gets a row in the same pull
request.

**Where the E2E column is empty** the function has no screen of its own, or needs an outside
service that a test must not call (Google, Spotify, inFakt, Cal.com). The last column then names the
suite that covers it, on a real database (`*.rls.test.ts`) where it writes data.

## Accounts and access

| #          | Function                                                    | E2E                                                                                    | Also                                                                                                   |
| ---------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1750       | Sign in with e-mail and password                            | F01.1, F01.2, `e2e/auth/role-login.spec.ts`, `e2e/auth/account-lockout.spec.ts`        |                                                                                                        |
| 1753, 1755 | Accept an invitation and set a password                     | F02.3, `e2e/auth/shadow-claim-with-data.spec.ts`                                       |                                                                                                        |
| 1754, 1756 | Reset a forgotten password from the mailed link             | F01.3, F01.3b                                                                          | `app/auth/actions.rls.test.ts`                                                                         |
| 1757       | Sign out                                                    | F01.4, `e2e/auth/sign-out.spec.ts`                                                     |                                                                                                        |
| 1758       | `/dashboard` and the API refuse who must not get in         | `e2e/cross-role/access-control.spec.ts`, `e2e/cross-role/api-anonymous-access.spec.ts` | `proxy.admin-gate.rls.test.ts`                                                                         |
| 1760       | Land on the view of one's role and switch it                | `e2e/auth/role-login.spec.ts`, `e2e/parent/student-parent.spec.ts`                     |                                                                                                        |
| 1773       | A teacher reaches only their own students                   | `e2e/cross-role/teacher-isolation.spec.ts`                                             | `lib/testing/rls/__tests__/core-tables.rls.test.ts`, `lib/testing/rls/classmate-isolation.rls.test.ts` |
| 1775, 2018 | Onboarding saves the role, level, goals and practice target | F01.5, F02.4, `e2e/onboarding/complete-flow.spec.ts`                                   |                                                                                                        |
| 1776       | Edit one's own details in Settings                          | `e2e/teacher/settings-persist.spec.ts`                                                 |                                                                                                        |
| 1779       | Ask for the account to be deleted, and take it back         | `e2e/settings/account-deletion.spec.ts`, `e2e/admin/deletion-requests.spec.ts`         |                                                                                                        |
| 1781, 2038 | Side bar and top bar                                        | `e2e/dashboard/sidebar.spec.ts`, `e2e/dashboard/topbar.spec.ts`                        |                                                                                                        |
| 2037       | Getting around on a phone                                   | `e2e/mobile/mobile-responsiveness.spec.ts`, `e2e/mobile/list-mobile.spec.ts`           |                                                                                                        |
| 1782       | The shared frame of every page, the "not found" page        | `e2e/smoke/critical-path.spec.ts`                                                      |                                                                                                        |

## Students

| #          | Function                                           | E2E                                                                                                                                   | Also                                                                                    |
| ---------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1764       | Browse and filter the list of students             | F12.1, `e2e/teacher/users-management.spec.ts`                                                                                         |                                                                                         |
| 1765, 2029 | The student's card: lessons, repertoire, practice  | `e2e/teacher/student-card-tabs.spec.ts`, `e2e/teacher/student-preferences.spec.ts`                                                    |                                                                                         |
| 1767       | Add a student, also without an account             | F02.1, F12.1, `e2e/teacher/student-intake.spec.ts`                                                                                    |                                                                                         |
| 1768       | Send the invitation                                | F02.2, `e2e/teacher/student-onboarding.spec.ts`                                                                                       |                                                                                         |
| 1766, 2032 | Edit an account, change roles, deactivate, restore | F11.2, F11.4, `e2e/teacher/users-management.spec.ts`, `e2e/cross-role/users-permissions.spec.ts`                                      |                                                                                         |
| 1761, 2025 | The teacher's day: lessons and who needs attention | F07.3, `e2e/teacher/backfill-at-risk.spec.ts`, `e2e/mobile/mobile-responsiveness.spec.ts`                                             |                                                                                         |
| 1762, 1838 | The student's dashboard                            | F07.2, `e2e/student/dashboard.spec.ts`, `e2e/student/song-of-the-week.spec.ts`                                                        | `components/dashboard/student/student-home.helpers.unit.test.ts` (streak, achievements) |
| –          | A parent sees their children, and only them        | `e2e/parent/dashboard.spec.ts`, `e2e/parent/two-children.spec.ts`, `e2e/parent/family-isolation.spec.ts`, `e2e/parent/invite.spec.ts` |                                                                                         |

## Lessons

| #          | Function                                                  | E2E                                                                                                    | Also                                                   |
| ---------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| 1787       | The list, its order and filters                           | F03.2, `e2e/teacher/lesson-list-row.spec.ts`, `e2e/student/lessons-read.spec.ts`                       |                                                        |
| 1788       | The lesson page                                           | F04.4, `e2e/student/lessons-read.spec.ts`                                                              |                                                        |
| 1789       | Schedule a lesson, also a weekly series                   | F03.1, F03.3, `e2e/teacher/lesson-duration-format.spec.ts`, `e2e/teacher/lesson-repeat-weekly.spec.ts` |                                                        |
| 1790, 1929 | Edit and delete a lesson                                  | `e2e/teacher/lessons-crud.spec.ts`                                                                     | `app/dashboard/lessons/actions.not-saved.rls.test.ts`  |
| 1794, 1932 | Songs of the lesson, their stage and notes                | F04.1, F04.2, `e2e/teacher/lesson-song-status.spec.ts`                                                 |                                                        |
| 1795       | Homework straight from a lesson                           | `e2e/teacher/lesson-homework.spec.ts`                                                                  |                                                        |
| 1798       | Confirm that a past lesson took place, correct the answer | `e2e/teacher/lesson-attendance.spec.ts`                                                                | `app/actions/lesson-attendance.rls.test.ts`            |
| 1928       | Correct the lesson notes                                  | F04.3                                                                                                  |                                                        |
| 1797, 1934 | A Cal.com booking creates, moves, cancels one             |                                                                                                        | `lib/testing/rls/__tests__/calcom-webhook.rls.test.ts` |

## Homework

| #    | Function                                 | E2E                                                                                                       | Also |
| ---- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---- |
| 1663 | The list and its filters                 | `e2e/teacher/assignments-filter.spec.ts`, `e2e/student/assignments-interact.spec.ts`                      |      |
| 1664 | The student's view of their homework     | F05.2, `e2e/student/assignments-interact.spec.ts`                                                         |      |
| 1665 | Set homework                             | F05.1, `e2e/teacher/assignment-target-submission.spec.ts` (skipped while `SHOW_ASSIGNMENT_EXTRAS` is off) |      |
| 1666 | Edit homework                            | `e2e/teacher/assignments-crud.spec.ts`                                                                    |      |
| 1669 | Details and history of changes           | F05.4, `e2e/teacher/assignment-history.spec.ts`                                                           |      |
| 1670 | Start and finish it; the teacher is told | F05.3, F05.5                                                                                              |      |
| 1671 | Tick the steps                           | `e2e/student/assignments-interact.spec.ts`, `e2e/teacher/assignment-checklist-exercise.spec.ts`           |      |
| 2163 | Delete or archive homework in the app    | not built (the API route is covered by `e2e/teacher/assignments-crud.spec.ts`)                            |      |

## Songs and repertoire

| #                | Function                                   | E2E                                                                                                                            | Also                                           |
| ---------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| 1579, 1967       | Browse, search and filter the catalogue    | F06.3, `e2e/student/songs-read.spec.ts`, `e2e/teacher/song-list-row.spec.ts`, `e2e/cross-role/songs-difficulty-filter.spec.ts` |                                                |
| 1580, 1969, 1970 | The song page: chords, lyrics, tablature   | `e2e/cross-role/song-detail-content-tabs.spec.ts`                                                                              |                                                |
| 4206             | The teacher's recordings of a song (links) | `e2e/cross-role/song-recordings.spec.ts`                                                                                       | `app/actions/song-recordings.rls.test.ts`      |
| 1586, 1974, 1977 | Practise with the song card, also slower   | `e2e/cross-role/song-card.spec.ts`                                                                                             |                                                |
| 1588, 1589       | Add and edit a song                        | F06.1, F06.2, `e2e/teacher/songs-crud.spec.ts`                                                                                 | `lib/testing/rls/songs-author.rls.test.ts`     |
| 1593             | Delete a song                              | `e2e/teacher/song-delete.spec.ts`                                                                                              | `lib/testing/rls/song-soft-delete.rls.test.ts` |
| 1594             | Copy a song, also a colleague's            | `e2e/teacher/song-detail-duplicate.spec.ts`, `e2e/cross-role/teacher-isolation.spec.ts`                                        | `lib/testing/rls/songs-author.rls.test.ts`     |
| 1603, 1604       | The student's repertoire and own rating    | F06.4, `e2e/student/repertoire.spec.ts`, `e2e/student/want-to-learn.spec.ts`                                                   |                                                |
| 1605             | The teacher runs a student's repertoire    | `e2e/teacher/student-card-tabs.spec.ts`                                                                                        |                                                |
| 1606             | Give a song to a student                   | `e2e/teacher/song-detail-quick-assign.spec.ts`                                                                                 |                                                |
| 1607             | Take a song out of a student's repertoire  | `e2e/teacher/student-card-tabs.spec.ts`                                                                                        | `app/actions/repertoire.rls.test.ts`           |

## Practice, chords and skills

| #          | Function                                       | E2E                                                                             | Also |
| ---------- | ---------------------------------------------- | ------------------------------------------------------------------------------- | ---- |
| 1834       | Log a practice session                         | F07.1, `e2e/student/practice.spec.ts`, `e2e/student/practice-bpm.spec.ts`       |      |
| 1835       | History, and undo of today's session           | `e2e/student/practice.spec.ts`                                                  |      |
| 1836       | The teacher reads the student's practice       | `e2e/teacher/student-card-tabs.spec.ts`                                         |      |
| 1691       | The chord quiz                                 | F08.1, `e2e/student/chord-quiz-srs.spec.ts`, `e2e/student/quiz-history.spec.ts` |      |
| 1695       | The fretboard                                  | F09.1, F09.2, `e2e/teacher/fretboard.spec.ts`, `e2e/student/fretboard.spec.ts`  |      |
| 1701, 1702 | The chord map, for the student and the teacher | `e2e/cross-role/chord-map.spec.ts`                                              |      |
| 1878       | The teacher rates skills                       | F08.2, F08.3, `e2e/cross-role/student-skills.spec.ts`                           |      |
| 1881       | The student reads their own list               | `e2e/cross-role/my-skills.spec.ts`                                              |      |
| –          | Theory courses, from writing to a question     | `e2e/teacher/theory-course.spec.ts`, `e2e/cross-role/theory-reading.spec.ts`    |      |

## Billing

| #          | Function                                       | E2E                                                                                                                     | Also                                                                                                        |
| ---------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1679, 1680 | Price list, start of billing                   | F13.1 (price list), `e2e/teacher/billing.spec.ts` (edit, switch off); start: `app/actions/billing-settings.rls.test.ts` |                                                                                                             |
| 1682, 1683 | Sell a package, record or withdraw a payment   | F13.2, `e2e/teacher/billing.spec.ts`                                                                                    |                                                                                                             |
| 1684, 1687 | Balance: every lesson held takes one off       | F13.3                                                                                                                   |                                                                                                             |
| 1685, 2127 | The student and the parent see what to pay     | F13.4 (student), `e2e/teacher/billing.spec.ts` (parent), `e2e/parent/student-parent-billing.spec.ts`                    |                                                                                                             |
| 1688       | Issue an inFakt document                       |                                                                                                                         | `lib/invoicing/infakt-client.unit.test.ts`, `lib/services/billing/invoice-sync.rls.test.ts`                 |
| 1689       | Record a payment reported by inFakt            |                                                                                                                         | `lib/services/billing/infakt-webhook-event.rls.test.ts`, `lib/services/billing/invoice-payment.rls.test.ts` |
| 2705       | Pay for the first lesson from the booking mail | not built                                                                                                               |                                                                                                             |

## Notifications

| #          | Function                                      | E2E                                                    | Also                                                                                                   |
| ---------- | --------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| 1811, 1812 | The bell and the inbox                        | F10.1, F10.2, `e2e/notifications/inbox.spec.ts`        |                                                                                                        |
| 1813       | Choose what to be told about                  | F10.3, `e2e/notifications/prefs.spec.ts`               |                                                                                                        |
| 1814       | Unsubscribe from the link in a mail           | `e2e/public/information-pages.spec.ts` (a forged link) | `app/api/notifications/unsubscribe/route.rls.test.ts` (a real one)                                     |
| 1815, 1817 | The right channel; a copy to the parent       |                                                        | `lib/services/notification-service.test.ts`, `lib/services/notification-service.guardian.unit.test.ts` |
| 1816       | The queue: sending, retries, limits           | F10.4                                                  | `lib/email/retry-handler.rls.test.ts`, `lib/notifications/queue-notification.rls.test.ts`              |
| 1819       | Reminder 24 h before a lesson                 | F03.4                                                  |                                                                                                        |
| 1826       | Every mail template renders in both languages |                                                        | `lib/email/templates/all-templates.smoke.test.ts`                                                      |
| 2199–2201  | Mails for joining and for a new password      | F01.3b, F02.2, F02.3                                   |                                                                                                        |
| 2204, 2205 | A moved or cancelled lesson                   | `e2e/cross-role/lesson-change-notice.spec.ts`          |                                                                                                        |
| 2206       | The summary after a lesson                    | F04.6                                                  | `lib/testing/rls/lesson-recap-cancelled.rls.test.ts` (the automatic one)                               |
| 2208       | New homework                                  |                                                        | `app/actions/assignment-created-notice.rls.test.ts`                                                    |
| 2209       | A student finished their homework             | F05.5                                                  |                                                                                                        |

## AI assistant

The `@ai` specs need a model and run nightly, not on a pull request.

| #          | Function                                           | E2E                                                                | Also                                                                                                                                                              |
| ---------- | -------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1645, 1661 | The chat, and the answer as it is being written    | `e2e/ai/ai-playground.spec.ts`, `e2e/ai/lesson-notes-form.spec.ts` |                                                                                                                                                                   |
| 2143       | The page with the AI tools                         | `e2e/cross-role/access-control.spec.ts`                            | `app/dashboard/ai/page.test.tsx`, `components/dashboard/admin/StudentProgressInsights.test.tsx`, `components/dashboard/admin/EmailDraftGenerator.result.test.tsx` |
| 1656, 2145 | Choice of the provider and the model, the fallback |                                                                    | `lib/ai/providers/fallback.test.ts`, `lib/ai/model-mappings.test.ts`                                                                                              |
| 1657, 2147 | Who may use it and how often                       | `e2e/cross-role/access-control.spec.ts`                            | `lib/ai/auth.test.ts`, `lib/ai/ai-rate-limiter.test.ts`                                                                                                           |

## Administration and recordings

| #                      | Function                                                                               | E2E                                                                                   | Also                                              |
| ---------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1630                   | State of the services                                                                  | `e2e/admin/debug-dashboard.spec.ts`                                                   | `app/api/health/route.rls.test.ts`                |
| 1631                   | The address an outside monitor asks                                                    |                                                                                       | `__tests__/app/api/health/live.test.ts`           |
| 1632, 1633             | The log of warnings and errors                                                         | F11.6, `e2e/admin/system-logs.spec.ts`                                                | `lib/logger/pino-backend.unit.test.ts`            |
| 1636                   | The admin's dashboard                                                                  | F11.3, `e2e/admin/lockout-widget.spec.ts`                                             | `lib/services/admin-platform-queries.rls.test.ts` |
| 1638, 2184             | API keys, and a client that uses one                                                   | `e2e/settings/api-keys.spec.ts`, `e2e/cross-role/api-auth-roles.spec.ts`              |                                                   |
| 1704, 1707, 2231, 2233 | Recordings of a song and the planned posts (hidden, `SHOW_SONG_EXTRAS`: specs skipped) | `e2e/teacher/song-production-work.spec.ts`, `e2e/teacher/song-production-tab.spec.ts` | `lib/testing/rls/__tests__/content.rls.test.ts`   |

## Public pages

| #    | Function                           | E2E                                                                 | Also |
| ---- | ---------------------------------- | ------------------------------------------------------------------- | ---- |
| 1871 | The landing page                   | `e2e/smoke/landing-page.spec.ts`                                    |      |
| 1872 | The fretboard without an account   | `e2e/public/fretboard-public.spec.ts`                               |      |
| 1873 | A teacher leaves their address     | `e2e/smoke/for-teachers.spec.ts`, `e2e/admin/teacher-leads.spec.ts` |      |
| 1874 | Privacy policy and the beta notice | `e2e/public/information-pages.spec.ts`                              |      |

## Not in the table

Building, deploying, migrations, backups, monitoring and the tests themselves are core for the
project but nobody uses them from a screen; CI and `docs/runbooks/` cover them.

Never exercised by any automatic test, because it needs the real service: signing in with Google,
the calendar sync against Google, the Spotify connection and issuing a document in inFakt. The code
around them is tested with the service faked.
