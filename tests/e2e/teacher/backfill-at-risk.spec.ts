import { test, expect } from '../../fixtures';
import { claimStudentAccount } from '../../helpers/claimed-student';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { SHOW_PRACTICE_FEATURES } from '../../../lib/config/features';

/**
 * Gated on SHOW_PRACTICE_FEATURES: "at risk" is defined purely as
 * days-since-practice, so with the flag off the card this spec drives is not
 * mounted and every assertion below would fail on a missing element rather
 * than on a real regression. The flag was off 2026-07-31 → 2026-08-19 (#738
 * turned it back on), and this spec sat skipped for that whole window — long
 * enough for its assumptions about the dev roster to go stale unnoticed. Keep
 * the seeding self-sufficient rather than tuned to today's data.
 *
 * Teacher Dashboard — "Needs attention" card: practice-gap flags. The tiers
 * are shared (lib/services/student-health.helpers.ts, practiceTier): >= 7 days
 * is listed here ("watch"), >= 14 is "at risk" and turns the student's health
 * dot red. The Student Detail at-risk banner is a separate surface.
 *
 * `getAtRiskStudents(teacherId, now)` only considers students this teacher
 * teaches who have claimed their account (signed in at least once), then —
 * per student — takes the MOST RECENT `last_practiced_at` across ALL of their
 * `student_repertoire` rows and flags them if that single most-recent date is
 * >= PRACTICE_WATCH_DAYS old (or null). It is not a per-song check: seeding one
 * additional stale song is a no-op if the student already has any fresher row elsewhere in their
 * catalog. The shared `student@dev.local` fixture used here has its own
 * ambient repertoire data (from other specs / dev seed generation) that can
 * legitimately sit anywhere relative to the 7-day boundary, so to keep this
 * deterministic we temporarily push ALL of that student's existing rows
 * stale too (restored in `afterAll`), not just our own dedicated marker row.
 */

const LESSON_TITLE = 'E2E At-Risk Backfill Lesson';
const SONG_TITLE = 'E2E At-Risk Backfill Song';
const STALE_DAYS = 10;

let teacherId = '';
let studentId = '';
let lessonId: string | null = null;
let songId: string | null = null;
let repertoireId: string | null = null;
let otherRepertoireBackup: { id: string; last_practiced_at: string | null }[] = [];
/** One row per OTHER roster student, freshened so they cannot outrank ours. */
let competitorBackup: { id: string; last_practiced_at: string | null }[] = [];

test.describe.configure({ mode: 'serial' });

test.skip(
  !SHOW_PRACTICE_FEATURES,
  'Needs attention card is hidden while SHOW_PRACTICE_FEATURES is off'
);

test.describe(
  'Teacher dashboard — Needs attention card (at-risk)',
  { tag: ['@teacher', '@dashboard'] },
  () => {
    test.beforeAll(async () => {
      const db = adminClient();
      [teacherId, studentId] = await Promise.all([getTeacherId(db), getStudentId(db)]);
      await claimStudentAccount();

      // Wipe any leftovers from a prior incomplete run (idempotent, scoped by
      // our own marker titles so we never touch unrelated fixture data).
      const { data: staleSongs } = await db.from('songs').select('id').eq('title', SONG_TITLE);
      for (const s of staleSongs ?? []) {
        await db.from('student_repertoire').delete().eq('song_id', s.id);
        await db.from('songs').delete().eq('id', s.id);
      }
      await db
        .from('lessons')
        .delete()
        .eq('teacher_id', teacherId)
        .eq('student_id', studentId)
        .eq('title', LESSON_TITLE);

      // Lesson establishes the teacher↔student relationship getAtRiskStudents
      // requires. Scheduled far outside the current week so it doesn't leak
      // into "today's lessons" or the Week Density card.
      const { data: lesson, error: lessonError } = await db
        .from('lessons')
        .insert({
          teacher_id: teacherId,
          student_id: studentId,
          title: LESSON_TITLE,
          scheduled_at: '2026-09-15T10:00:00Z',
          status: 'SCHEDULED',
        })
        .select('id')
        .single();
      if (lessonError || !lesson) throw new Error(`seed lesson failed: ${lessonError?.message}`);
      lessonId = lesson.id;

      // Dedicated song, not a shared/"first" one, so we never clobber another
      // spec's student_repertoire row for the same student.
      const { data: song, error: songError } = await db
        .from('songs')
        .insert({ title: SONG_TITLE })
        .select('id')
        .single();
      if (songError || !song) throw new Error(`seed song failed: ${songError?.message}`);
      songId = song.id;

      const stale = new Date();
      stale.setDate(stale.getDate() - STALE_DAYS);

      const { data: rep, error: repError } = await db
        .from('student_repertoire')
        .insert({
          student_id: studentId,
          song_id: songId,
          last_practiced_at: stale.toISOString(),
        })
        .select('id')
        .single();
      if (repError || !rep) throw new Error(`seed repertoire failed: ${repError?.message}`);
      repertoireId = rep.id;

      // getAtRiskStudents flags a student by their single MOST RECENT
      // last_practiced_at across every song, not per-song — so any fresher
      // pre-existing row for this shared fixture student would mask the one
      // we just seeded. Back up and stale-out everything else too.
      const { data: otherRows } = await db
        .from('student_repertoire')
        .select('id, last_practiced_at')
        .eq('student_id', studentId)
        .neq('id', repertoireId);
      otherRepertoireBackup = otherRows ?? [];
      for (const row of otherRepertoireBackup) {
        await db
          .from('student_repertoire')
          .update({ last_practiced_at: stale.toISOString() })
          .eq('id', row.id);
      }

      // getAtRiskStudents returns only the worst FIVE, ranked never-practised
      // first and then by longest gap. ANY other roster student who is also at
      // risk can therefore push ours past that cap — not just the ones who have
      // never practised, but equally anyone whose most recent session is older
      // than our STALE_DAYS.
      //
      // This block used to freshen only the never-practised rows, on the stated
      // assumption that "this teacher's roster already contains exactly five
      // such students". That is a fact about whatever the dev stack happened to
      // hold on the day it was written, not a property of the fixture, and the
      // spec had been skipped since 2026-07-31 (SHOW_PRACTICE_FEATURES off) so
      // nothing re-checked it. When #738 turned the flag back on, the spec woke
      // up against different data and our student ranked outside the top five
      // again — the card rendered, without our row in it.
      //
      // So do not count competitors: demote all of them. Restored in afterAll.
      const { data: lessonRows } = await db
        .from('lessons')
        .select('student_id')
        .eq('teacher_id', teacherId)
        .is('deleted_at', null);
      const rosterIds = Array.from(new Set((lessonRows ?? []).map((r) => r.student_id as string)));

      const { data: competitorRows } = await db
        .from('student_repertoire')
        .select('id, last_practiced_at, student_id')
        .in('student_id', rosterIds);

      // One row per competing student is enough, whatever its current value:
      // getAtRiskStudents reduces a student to the MAX last_practiced_at across
      // their rows, so a single fresh row puts them under the 7-day threshold
      // and out of the ranking entirely. Touching every one of their ~120 rows
      // to achieve that would be a needlessly wide mutation.
      const onePerStudent = new Map<string, { id: string; last_practiced_at: string | null }>();
      for (const row of competitorRows ?? []) {
        const sid = row.student_id as string;
        if (sid === studentId || onePerStudent.has(sid)) continue;
        onePerStudent.set(sid, { id: row.id as string, last_practiced_at: row.last_practiced_at });
      }
      competitorBackup = [...onePerStudent.values()];

      for (const row of competitorBackup) {
        await db
          .from('student_repertoire')
          .update({ last_practiced_at: new Date().toISOString() })
          .eq('id', row.id);
      }
    });

    test.afterAll(async () => {
      const db = adminClient();
      for (const row of competitorBackup) {
        await db
          .from('student_repertoire')
          .update({ last_practiced_at: row.last_practiced_at })
          .eq('id', row.id);
      }
      for (const row of otherRepertoireBackup) {
        await db
          .from('student_repertoire')
          .update({ last_practiced_at: row.last_practiced_at })
          .eq('id', row.id);
      }
      if (repertoireId) await db.from('student_repertoire').delete().eq('id', repertoireId);
      if (songId) await db.from('songs').delete().eq('id', songId);
      if (lessonId) await db.from('lessons').delete().eq('id', lessonId);
    });

    // The card sits in the desktop composition (`hidden md:block`); phones get
    // TeacherMobileTop instead, so on a phone project every row is hidden.
    test.skip(({ isMobile }) => isMobile, 'Needs attention card is desktop-only');

    test.beforeEach(async ({ loginAs }) => {
      await loginAs('teacher');
    });

    test('renders the at-risk student with a plausible days badge and a working profile link', async ({
      page,
    }) => {
      test.skip(!repertoireId, 'Seed data not created in beforeAll');

      const db = adminClient();
      const { data: profile } = await db
        .from('profiles')
        .select('full_name, email')
        .eq('id', studentId)
        .single();
      const identifier = profile?.full_name || profile?.email || studentId;

      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');

      await expect(page.getByText('Needs attention', { exact: true }).first()).toBeVisible({
        timeout: 15_000,
      });

      // The Claude Design card (2026-10-10): one row per flag, the name block
      // links to the student's profile and the reason reads "No practice
      // logged in N days".
      const row = page
        .getByTestId('attention-row')
        .filter({ has: page.locator(`a[href="/dashboard/users/${studentId}"]`) });
      await expect(row).toBeVisible({ timeout: 15_000 });
      await expect(row).toContainText(identifier);

      const reason = row.getByText(/No practice logged in \d+ days/);
      await expect(reason).toBeVisible();
      const days = parseInt(((await reason.textContent()) ?? '').match(/\d+/)?.[0] ?? '0', 10);
      // Allow a couple of days of drift for slow CI clocks / late runs.
      expect(days).toBeGreaterThanOrEqual(STALE_DAYS);
      expect(days).toBeLessThanOrEqual(STALE_DAYS + 2);

      await row.locator(`a[href="/dashboard/users/${studentId}"]`).click();
      // Longer timeout: first navigation to this route triggers a cold
      // Turbopack compile in dev mode (same rationale as the login redirect
      // wait in auth.fixture.ts).
      await expect(page).toHaveURL(new RegExp(`/dashboard/users/${studentId}$`), {
        timeout: 45_000,
      });
      await expect(page.getByText(identifier).first()).toBeVisible({ timeout: 15_000 });
    });

    test('drops out of the card once the student has practiced recently', async ({ page }) => {
      test.skip(!repertoireId, 'Seed data not created in beforeAll');

      const db = adminClient();
      await db
        .from('student_repertoire')
        .update({ last_practiced_at: new Date().toISOString() })
        .eq('id', repertoireId as string);

      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');

      // Same row locator as the test above: an attention row linking to OUR
      // student. (The old filter matched copy that no longer exists, so its
      // toHaveCount(0) could never fail.)
      await expect(page.locator('main').first()).toBeVisible({ timeout: 15_000 });
      await expect(
        page
          .getByTestId('attention-row')
          .filter({ has: page.locator(`a[href="/dashboard/users/${studentId}"]`) })
      ).toHaveCount(0);
      // The card's hidden-when-empty state is covered by TeacherDashboard.test.tsx.
    });
  }
);
