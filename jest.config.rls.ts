import type { Config } from 'jest';
import nextJest from 'next/jest.js';

const createJestConfig = nextJest({ dir: './' });

/**
 * Jest config for RLS-real integration tests against a live Supabase instance.
 *
 * Crucially, this config DOES NOT mock `@supabase/supabase-js` — the unit and
 * integration configs alias it to a stub, which would defeat the purpose of
 * testing RLS policies. This is the config for any test of code that touches data.
 *
 * Run via: `npm run test:rls`. Suites auto-skip via `describeIfRls` if no
 * service-role key is available (e.g. on contributor machines without local
 * Supabase running).
 *
 * `setupFiles` loads `.env.local` by hand: next/jest refuses to read it under
 * NODE_ENV=test, which made every suite here skip silently. See
 * lib/testing/rls/jest.setup-env.ts.
 *
 * `next/headers` and `next/cache` are Next's request context, which does not
 * exist in Jest. They map to lib/testing/rls/next-request.ts / next-cache.ts,
 * so a server action called from a test reads the session of the user the test
 * signed in with `actAs()` — a real JWT against the real stack.
 *
 * CI sets RLS_REQUIRED=1: a run without database credentials then fails in
 * global setup instead of skipping every suite and reporting green.
 */

// When running inside a worktree (cwd at .claude/worktrees/<name>/), ignore the
// OTHER worktrees but allow the current one. When running from main, ignore all
// worktrees. A blanket `/.claude/` ignore breaks worktree test runs entirely.
const worktreeMatch = process.cwd().match(/\.claude\/worktrees\/([^/]+)/);
const worktreeIgnorePattern = worktreeMatch
  ? `/\\.claude/worktrees/(?!${worktreeMatch[1]}/)`
  : '/\\.claude/worktrees/';
const config: Config = {
  coverageProvider: 'v8',
  testEnvironment: 'node',
  testTimeout: 30_000,

  setupFiles: ['<rootDir>/lib/testing/rls/jest.setup-env.ts'],
  // Sweep a killed run's leftovers first; delete this run's rows last and fail
  // the run if that is impossible (lib/testing/rls/run-marker.ts).
  globalSetup: '<rootDir>/lib/testing/rls/jest.global-setup.ts',
  globalTeardown: '<rootDir>/lib/testing/rls/jest.global-teardown.ts',

  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
    '^next/headers$': '<rootDir>/lib/testing/rls/next-request.ts',
    '^next/cache$': '<rootDir>/lib/testing/rls/next-cache.ts',
    // Server actions translate their messages; without a request there is no locale.
    '^next-intl/server$': '<rootDir>/lib/testing/__mocks__/next-intl-server.ts',
  },

  // Coverage locks for code tested here, on the real database, instead of in
  // the mocked unit suite. The `rls` CI job runs with --coverage, so these are
  // enforced there; a local run without --coverage ignores them. Levels are
  // what the real-DB suites reach: what stays uncovered is the fallback for a
  // database error that carries no message, and a failed write the database
  // only produces when it is down — not worth faking a database for.
  collectCoverageFrom: [
    'app/actions/account.ts',
    'app/actions/ai-conversations.ts',
    'app/actions/ai-history.ts',
    'app/actions/assignment-status.ts',
    'app/actions/billing-corrections.ts',
    'app/actions/billing-invoices.ts',
    'app/actions/assignment-templates.ts',
    'app/actions/fretboard-presets.ts',
    'app/actions/import-csv-songs.ts',
    'app/actions/billing-purchases.ts',
    'app/actions/billing-validity.ts',
    'app/actions/chord-quiz.ts',
    'app/actions/chord-srs.ts',
    'app/actions/lesson-attendance.ts',
    'app/actions/lesson-edit.ts',
    'app/actions/practice.ts',
    'app/actions/song-links.ts',
    'app/actions/song-of-the-week.ts',
    'app/actions/song-recordings.ts',
    'app/actions/song-requests.ts',
    'app/actions/song-sections.ts',
    'app/actions/songs.ts',
    'app/actions/student-skills.ts',
    'app/actions/student/dashboard.repertoire.ts',
    'app/actions/student/dashboard.ts',
    'app/actions/teacher/dashboard.ts',
    'lib/access/song-author.ts',
    'lib/ai/registry/context-fetcher.ts',
    'lib/auth/invite-scope.ts',
    'lib/services/assignment-completion-notifier.ts',
    'lib/services/assignments-list-db.ts',
    'lib/services/lesson-brief-queries.ts',
    'lib/services/student-export/student-export-queries.ts',
    'lib/services/student-private-note-queries.ts',
    'lib/services/student-skills-queries.ts',
    'lib/services/auth-account-queries.ts',
    'lib/services/checklist-exercises.ts',
    'lib/services/chord-quiz-days-queries.ts',
    'lib/services/chord-quiz-history-queries.ts',
    'lib/services/chord-quiz-stats-queries.ts',
    'lib/services/assignment-lesson.ts',
    'lib/services/calendar-teacher-connection.ts',
    'lib/services/next-lesson-days.ts',
    'lib/services/theory-course-students.ts',
    'lib/services/theory-progress.ts',
    'lib/services/theory-questions.ts',
    'lib/services/theory-question-notify.ts',
    'lib/services/student-health-queries.ts',
    'lib/services/student-home-queries.ts',
    'lib/services/student-home-repertoire-queries.ts',
    'lib/services/teacher-dashboard-any-lesson.ts',
    'lib/services/teacher-dashboard-studio-queries.ts',
    'lib/services/teacher-dashboard-accounts-queries.ts',
    'lib/services/teacher-student-edit.ts',
    'lib/services/users-list-queries.ts',
    'app/actions/tasks.ts',
    'app/actions/teacher-leads.ts',
    'lib/services/admin-platform-queries.ts',
    'lib/services/billing/*-queries.ts',
    'lib/services/billing/billing-start.ts',
    'lib/services/billing/first-lesson-held.ts',
    'lib/services/billing/first-lesson-offer.ts',
    'lib/services/billing/infakt-webhook-event.ts',
    'lib/services/billing/invoice-claim.ts',
    'lib/services/billing/invoice-issue.ts',
    'lib/services/billing/invoice-payer.ts',
    'lib/services/billing/invoice-payment.ts',
    'lib/services/billing/invoice-purchase.ts',
    'lib/services/billing/invoice-reconcile.ts',
    'lib/services/billing/invoice-settle.ts',
    'lib/services/billing/invoice-sync.ts',
    'lib/services/billing/invoice-withdraw.ts',
    'lib/services/billing/next-expiry.ts',
    'lib/services/billing/package-expiry.ts',
    'lib/services/billing/package-lessons-left.ts',
    'lib/services/billing/package-sale.ts',
    'lib/services/billing/store-sale.ts',
    'lib/email/retry-handler.ts',
    'lib/cron/audit-partitions.ts',
    'lib/cron/cron-runs.ts',
    'lib/cron/due-deletion-requests.ts',
    'lib/services/song-detail-queries.ts',
    'lib/services/song-recording-path.ts',
    'lib/services/song-recordings.ts',
    'lib/services/song-request-review.ts',
    'lib/services/song-request-notify.ts',
    'lib/services/songs-list-queries.ts',
    'lib/services/in-app-notice.ts',
    'lib/services/lesson-transcript-draft-access.ts',
    'lib/notifications/billing-notices.ts',
    'lib/services/billing/first-lesson-invite.ts',
    'lib/services/teacher-invite-queries.ts',
    'lib/notifications/payment-notices.ts',
    'lib/notifications/lessons-low-notices.ts',
    'lib/notifications/package-expiring-notices.ts',
    'lib/access/possible-duplicate-student.ts',
    'lib/notifications/lesson-change-mail.ts',
    'lib/notifications/outdated-lesson-change.ts',
    'lib/services/admin-widget-queries.ts',
    'lib/services/calcom-duplicate-notice.ts',
    'lib/google.ts',
    'lib/services/lessons-queries.ts',
    'lib/services/admin-dashboard-queries.ts',
    'lib/services/student-activity-helpers.ts',
    'lib/services/student-activity-service.ts',
    'lib/services/sync-conflict-resolver.ts',
    'lib/services/teacher-dashboard-backfill-queries.ts',
    'lib/services/notification-monitoring.ts',
    'lib/services/webhook-renewal.ts',
    'lib/services/google-channel-renewal.ts',
  ],
  coverageReporters: ['text'],
  coverageThreshold: {
    // Every collected file has its own lock below; nothing is left for a global one.
    global: {},
    // Uncovered: the utilization arithmetic, unit-tested.
    './lib/services/teacher-dashboard-backfill-queries.ts': {
      branches: 76,
      functions: 87,
      lines: 95,
      statements: 95,
    },
    './lib/services/notification-monitoring.ts': {
      branches: 87,
      functions: 100,
      lines: 99,
      statements: 99,
    },
    './lib/services/webhook-renewal.ts': {
      branches: 91,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/services/google-channel-renewal.ts': {
      branches: 92,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Uncovered: labels, colours and failed queries, unit-tested.
    './lib/services/lessons-queries.ts': {
      branches: 70,
      functions: 63,
      lines: 85,
      statements: 85,
    },
    // Uncovered: failed queries and missing counts, unit-tested.
    './lib/services/admin-dashboard-queries.ts': {
      branches: 47,
      functions: 100,
      lines: 93,
      statements: 93,
    },
    './lib/services/student-activity-helpers.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Uncovered: failed reads, unit-tested.
    './lib/services/student-activity-service.ts': {
      branches: 85,
      functions: 100,
      lines: 93,
      statements: 93,
    },
    // Uncovered: comparing a lesson with its event, unit-tested, and two failed queries.
    './lib/services/sync-conflict-resolver.ts': {
      branches: 86,
      functions: 71,
      lines: 81,
      statements: 81,
    },
    './lib/google.ts': {
      branches: 85,
      functions: 100,
      lines: 99,
      statements: 99,
    },
    './lib/access/possible-duplicate-student.ts': {
      branches: 70,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/notifications/lesson-change-mail.ts': {
      branches: 65,
      functions: 100,
      lines: 98,
      statements: 98,
    },
    './lib/notifications/outdated-lesson-change.ts': {
      branches: 60,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/services/admin-widget-queries.ts': {
      branches: 65,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/services/calcom-duplicate-notice.ts': {
      branches: 80,
      functions: 100,
      lines: 96,
      statements: 96,
    },
    './lib/services/teacher-dashboard-any-lesson.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Uncovered branch: a caller without a profile.
    './lib/services/theory-course-students.ts': {
      branches: 60,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Uncovered: the log line of a failed read.
    './lib/access/song-author.ts': { branches: 85, functions: 100, lines: 90, statements: 90 },
    // Uncovered: requireInviter, which nothing calls.
    './lib/auth/invite-scope.ts': { branches: 70, functions: 66, lines: 86, statements: 86 },
    // Uncovered: the e-mail change and the failed writes, both unit-tested.
    './app/actions/account.ts': { branches: 65, functions: 75, lines: 77, statements: 77 },
    // Uncovered branches: the fallbacks for an answer without rows and for a join given as
    // a list, which the database does not send.
    './app/actions/student/dashboard.repertoire.ts': {
      branches: 45,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './app/actions/student/dashboard.ts': {
      branches: 67,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Uncovered: the homework rows, whose query fails today, and the older activity and attention.
    './app/actions/teacher/dashboard.ts': {
      branches: 71,
      functions: 100,
      lines: 83,
      statements: 83,
    },
    // Uncovered: the log line for a failed notice.
    './lib/services/assignment-completion-notifier.ts': {
      branches: 60,
      functions: 100,
      lines: 90,
    },
    // Uncovered: an empty page, a failed list and the flat list, all unit-tested.
    './lib/services/users-list-queries.ts': {
      branches: 70,
      functions: 60,
      lines: 93,
      statements: 93,
    },
    // Uncovered: a call that throws instead of answering.
    './app/actions/ai-conversations.ts': {
      branches: 80,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    // Uncovered: a query that throws instead of answering, and a failed star write.
    './app/actions/ai-history.ts': { branches: 75, functions: 100, lines: 81, statements: 81 },
    // Uncovered: the log line of a failed second assessment.
    './app/actions/student-skills.ts': { branches: 85, functions: 100, lines: 95, statements: 95 },
    // Uncovered: the school-wide numbers (only a failed read of them runs), and the song
    // and the lesson no caller asks for.
    './lib/ai/registry/context-fetcher.ts': {
      branches: 75,
      functions: 65,
      lines: 80,
      statements: 80,
    },
    './app/actions/lesson-attendance.ts': {
      branches: 90,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './app/actions/assignment-status.ts': {
      branches: 90,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/services/admin-platform-queries.ts': {
      branches: 65,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './app/actions/billing-invoices.ts': {
      branches: 55,
      functions: 100,
      lines: 94,
      statements: 94,
    },
    // Failure lines (a database error on write) are the uncovered rest.
    './app/actions/assignment-templates.ts': {
      branches: 80,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    // Saved fretboard views: save, list and delete, the failed calls included.
    './app/actions/fretboard-presets.ts': {
      branches: 90,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    // Questions under a theory chapter: readers and in-app notices, through the real actions.
    './lib/services/theory-questions.ts': {
      branches: 80,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/services/theory-question-notify.ts': {
      branches: 80,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    // The lesson behind `?lessonId=` of the homework form: own, foreign, malformed id.
    './lib/services/assignment-lesson.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // Next lesson days for the homework form; the failed-read branch needs a broken database.
    './lib/services/calendar-teacher-connection.ts': {
      branches: 50,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/services/next-lesson-days.ts': {
      branches: 50,
      functions: 100,
      lines: 80,
      statements: 80,
    },
    // Theory chapter progress readers: both the reads and their failed-read branches run.
    './lib/services/theory-progress.ts': {
      branches: 80,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    // #4044: what stays uncovered is the auth server failing to answer.
    './lib/services/auth-account-queries.ts': {
      branches: 85,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    // The open branches are failed reads and null fallbacks.
    './lib/services/lesson-brief-queries.ts': {
      branches: 30,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/services/student-export/student-export-queries.ts': {
      branches: 75,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    // #3744: what stays uncovered is the log line for a failed read.
    './lib/services/student-private-note-queries.ts': {
      branches: 80,
      functions: 100,
      lines: 85,
      statements: 85,
    },
    './lib/services/student-skills-queries.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // The rest is the failed-read log line, which a real database does not produce on demand.
    './lib/services/checklist-exercises.ts': {
      branches: 50,
      functions: 100,
      lines: 90,
    },
    // A student's practice and next lesson: what stays uncovered is the log line of a failed read.
    './lib/services/student-health-queries.ts': {
      branches: 35,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    // The quiz streak, history and home numbers; the open branches are failed reads.
    './lib/services/chord-quiz-days-queries.ts': {
      branches: 30,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/services/chord-quiz-history-queries.ts': {
      branches: 85,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/services/chord-quiz-stats-queries.ts': {
      branches: 70,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    // #3737: the student dashboard's reads; the open branches are null fallbacks.
    './lib/services/student-home-queries.ts': {
      branches: 35,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    // The lower half of the same dashboard: songs and recent activity.
    './lib/services/student-home-repertoire-queries.ts': {
      branches: 75,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    // The teacher dashboard's roster, week comparison and library; the open branches are null fallbacks.
    './lib/services/teacher-dashboard-studio-queries.ts': {
      branches: 70,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    // Who claimed their account, for the teacher's dashboard; the open branches are null fallbacks.
    './lib/services/teacher-dashboard-accounts-queries.ts': {
      branches: 70,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    // #1563: the wrappers around teacher_update_student, on the real RPC.
    './lib/services/teacher-student-edit.ts': {
      branches: 50,
      functions: 100,
      lines: 80,
      statements: 80,
    },
    // #2085: what stays uncovered is a failed song or lesson insert, which a
    // valid row (title capped at 500 characters) cannot cause.
    './app/actions/import-csv-songs.ts': {
      branches: 70,
      functions: 100,
      lines: 80,
      statements: 80,
    },
    './app/actions/billing-corrections.ts': {
      branches: 75,
      functions: 100,
      lines: 94,
      statements: 94,
    },
    // The uncovered rest of these two is the log line of a failed call.
    './app/actions/billing-validity.ts': {
      branches: 70,
      functions: 100,
      lines: 88,
      statements: 88,
    },
    './lib/services/billing/next-expiry.ts': {
      branches: 75,
      functions: 100,
      lines: 85,
      statements: 85,
    },
    './lib/services/billing/package-lessons-left.ts': {
      branches: 50,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/services/billing/package-expiry.ts': {
      branches: 30,
      functions: 100,
      lines: 80,
      statements: 80,
    },
    './app/actions/billing-purchases.ts': {
      branches: 80,
      functions: 100,
      lines: 94,
      statements: 94,
    },
    // The chord quiz's review schedule: the uncovered rest is the log line of a failed query.
    './app/actions/chord-srs.ts': { branches: 60, functions: 100, lines: 85, statements: 85 },
    './app/actions/lesson-edit.ts': { branches: 90, functions: 100, lines: 100, statements: 100 },
    // The rest is the log line of a failed read or write.
    './lib/email/retry-handler.ts': { branches: 50, functions: 100, lines: 80, statements: 80 },
    // #3995: the uncovered rest is the throw for a failed call.
    './lib/cron/audit-partitions.ts': {
      branches: 50,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/cron/due-deletion-requests.ts': {
      branches: 50,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/cron/cron-runs.ts': { branches: 70, functions: 80, lines: 95, statements: 95 },
    // The uncovered rest is the log line of a failed schedule, after the round itself was saved.
    './app/actions/chord-quiz.ts': { branches: 94, functions: 100, lines: 98, statements: 98 },
    './app/actions/practice.ts': { branches: 89, functions: 100, lines: 100, statements: 100 },
    './app/actions/song-of-the-week.ts': {
      branches: 93,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './app/actions/song-requests.ts': {
      branches: 95,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './app/actions/song-sections.ts': {
      branches: 96,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // The uncovered rest is the recording state, unit-tested in app/actions/__tests__/song-recording.test.ts.
    './app/actions/songs.ts': { branches: 94, functions: 72, lines: 83, statements: 83 },
    './app/actions/song-links.ts': { branches: 90, functions: 100, lines: 95, statements: 95 },
    './app/actions/song-recordings.ts': {
      branches: 80,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/services/lesson-transcript-draft-access.ts': {
      branches: 90,
      functions: 100,
      lines: 100,
    },
    './lib/services/assignments-list-db.ts': {
      branches: 65,
      functions: 100,
      lines: 98,
      statements: 98,
    },
    './lib/services/song-detail-queries.ts': {
      branches: 82,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/services/songs-list-queries.ts': {
      branches: 92,
      functions: 100,
      lines: 99,
      statements: 99,
    },
    './lib/services/song-recording-path.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/services/song-recordings.ts': {
      branches: 50,
      functions: 100,
      lines: 80,
      statements: 80,
    },
    // The uncovered rest is the log line of a failed notice or lookup.
    './lib/services/song-request-notify.ts': { functions: 100, lines: 80, statements: 80 },
    './lib/services/in-app-notice.ts': { functions: 100, lines: 90, statements: 90 },
    './lib/services/song-request-review.ts': {
      branches: 75,
      functions: 80,
      lines: 95,
      statements: 95,
    },
    './app/actions/tasks.ts': { branches: 80, functions: 100, lines: 90, statements: 90 },
    // Uncovered: the lines that send the owner's mail when SMTP is not configured.
    './app/actions/teacher-leads.ts': { branches: 75, functions: 100, lines: 95, statements: 95 },
    './lib/services/billing/billing-queries.ts': {
      branches: 70,
      functions: 100,
      lines: 94,
      statements: 94,
    },
    // The uncovered rest is the log line of a failed write.
    './lib/services/billing/billing-start.ts': {
      branches: 50,
      functions: 50,
      lines: 90,
      statements: 90,
    },
    // What billing tells people. The uncovered branches are failed reads, which throw.
    './lib/notifications/billing-notices.ts': {
      branches: 90,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/notifications/payment-notices.ts': {
      branches: 70,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/notifications/lessons-low-notices.ts': {
      branches: 75,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/notifications/package-expiring-notices.ts': {
      branches: 75,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // The uncovered rest is the log line for a failed read.
    './lib/services/billing/first-lesson-invite.ts': {
      branches: 85,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/services/teacher-invite-queries.ts': {
      branches: 33,
      functions: 100,
      lines: 83,
      statements: 83,
    },
    './lib/services/billing/first-lesson-held.ts': {
      branches: 40,
      functions: 66,
      lines: 95,
      statements: 95,
    },
    './lib/services/billing/first-lesson-offer.ts': {
      branches: 50,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/services/billing/store-sale.ts': {
      branches: 85,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/services/billing/package-sale.ts': {
      branches: 90,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/services/billing/family-billing-queries.ts': {
      branches: 69,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/services/billing/student-account-queries.ts': {
      branches: 50,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    // The rest is the 503 for a database that does not answer the sale lookup.
    './lib/services/billing/infakt-webhook-event.ts': {
      branches: 70,
      functions: 100,
      lines: 96,
      statements: 96,
    },
    // The uncovered rest is a database that does not answer.
    './lib/services/billing/invoice-payer.ts': {
      branches: 60,
      functions: 100,
      lines: 85,
      statements: 85,
    },
    // Uncovered: the log lines of a write the database refuses.
    './lib/services/billing/invoice-claim.ts': {
      branches: 50,
      functions: 100,
      lines: 97,
      statements: 97,
    },
    './lib/services/billing/invoice-issue.ts': {
      branches: 85,
      functions: 100,
      lines: 97,
      statements: 97,
    },
    './lib/services/billing/invoice-payment.ts': {
      branches: 75,
      functions: 100,
      lines: 91,
      statements: 91,
    },
    // Uncovered: a sale that is gone by the time it is read.
    './lib/services/billing/invoice-purchase.ts': {
      branches: 50,
      functions: 100,
      lines: 100,
      statements: 100,
    },
    './lib/services/billing/invoice-reconcile.ts': {
      branches: 70,
      functions: 100,
      lines: 95,
      statements: 95,
    },
    './lib/services/billing/invoice-settle.ts': {
      branches: 80,
      functions: 100,
      lines: 90,
      statements: 90,
    },
    './lib/services/billing/invoice-sync.ts': {
      branches: 85,
      functions: 100,
      lines: 98,
      statements: 98,
    },
    './lib/services/billing/invoice-withdraw.ts': {
      branches: 70,
      functions: 100,
      lines: 80,
      statements: 80,
    },
    './lib/services/billing/student-billing-queries.ts': {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },

  testMatch: ['<rootDir>/**/*.rls.test.{ts,tsx}'],
  // No bare '/worktrees/' here: it also matched the CURRENT worktree's own path,
  // so `npm run test:rls` found 0 tests from inside any worktree (2026-10-20).
  testPathIgnorePatterns: ['/node_modules/', '/.next/', worktreeIgnorePattern],

  // One suite at a time: some of them change state the whole database shares.
  // The one worker is replaced when it has grown: with coverage on, a process
  // that runs every suite gets slower and slower (on CI 3.6 s a suite at the
  // start, 8.4 s at the end, and the job hit its time limit, #4184).
  maxWorkers: 1,
  workerIdleMemoryLimit: '500MB',
  clearMocks: true,

  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': ['babel-jest', { presets: ['next/babel'] }],
  },
};

export default createJestConfig(config);
