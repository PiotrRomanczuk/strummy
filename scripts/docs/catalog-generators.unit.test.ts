/**
 * The blueprint catalog generators' parsers (scripts/docs/catalog-*.mjs):
 * who an RLS policy lets through, a cron route's header comment, and the
 * notification subjects. Pure functions on strings — no database, no files.
 */
import { headerComment } from './catalog-crons.mjs';
import { parseSubjects } from './catalog-notifications.mjs';
import { whoOf } from './catalog-rls.mjs';

const policy = (over: Record<string, unknown>) => ({
  table: 'profiles',
  roles: ['authenticated'],
  using: null,
  check: null,
  ...over,
});

describe('whoOf', () => {
  it('reads the owner out of a wrapped auth.uid()', () => {
    const who = whoOf(
      policy({
        using: '((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin))',
      })
    );
    expect(who).toEqual(expect.arrayContaining(['own: user_id', 'admin']));
  });

  it('reads the owner of both sides of a profiles_update_own policy', () => {
    const expr = '((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin() AS is_admin))';
    expect(whoOf(policy({ cmd: 'UPDATE', using: expr, check: expr }))).toEqual([
      'admin',
      'own: user_id',
    ]);
  });

  it('reads the owner from current_profile_id() on either side of the comparison', () => {
    expect(
      whoOf(
        policy({
          using: '(student_id = ( SELECT current_profile_id() AS current_profile_id))',
          table: 'lessons',
        })
      )
    ).toEqual(['own: student_id']);
    expect(
      whoOf(policy({ using: '(current_profile_id() = teacher_id)', table: 'lessons' }))
    ).toEqual(['own: teacher_id']);
  });

  it('does not call a lookup in user_roles "own" (lesson_history insert)', () => {
    const who = whoOf(
      policy({
        table: 'lesson_history',
        cmd: 'INSERT',
        check:
          "(EXISTS ( SELECT 1\n   FROM user_roles\n  WHERE ((user_roles.profile_id = auth.uid()) AND (user_roles.role = 'admin'::user_role))))",
      })
    );
    expect(who).toEqual(['admin']);
  });

  it('does not call an alias comparison "own"', () => {
    const who = whoOf(
      policy({
        using:
          '(EXISTS ( SELECT 1 FROM lessons l WHERE ((l.teacher_id = profiles.id) AND (l.student_id = ( SELECT current_profile_id() AS current_profile_id)))))',
      })
    );
    expect(who).toEqual(['rule']);
  });

  it('names the helper roles, a service role, and open policies', () => {
    expect(
      whoOf(policy({ using: '( SELECT is_admin_or_teacher() AS is_admin_or_teacher)' }))
    ).toEqual(['admin', 'teacher']);
    expect(whoOf(policy({ roles: ['service_role'], using: 'true' }))).toEqual(['service role']);
    expect(whoOf(policy({ roles: ['anon'], using: 'true' }))).toEqual(['anyone']);
    expect(whoOf(policy({ using: 'true' }))).toEqual(['anyone signed in']);
  });
});

describe('headerComment', () => {
  it('keeps the first two sentences and drops the title line and the schedule claim', () => {
    const src = `/**
 * GET /api/cron/weekly-report
 *
 * Runs every Monday at 9 AM UTC to send the weekly report. Skips students without lessons.
 * A third sentence that is not kept.
 */
export async function GET() {}`;
    const { what, claims } = headerComment(src);
    expect(what).toBe('Send the weekly report. Skips students without lessons.');
    expect(claims).toMatch(/Monday at 9 AM/);
  });

  it('returns empty strings without a header', () => {
    expect(headerComment('export const x = 1;')).toEqual({ what: '', claims: '' });
  });
});

describe('parseSubjects', () => {
  const src = `
  const subjectMap: Record<NotificationType, (data: Record<string, unknown>) => string> = {
    lesson_reminder_24h: () =>
      locale === 'pl' ? 'Przypomnienie' : 'Upcoming Lesson Reminder',
    lesson_recap: (data) =>
      locale === 'pl'
        ? \`Podsumowanie: \${data.lessonTitle || 'Twoja lekcja'}\`
        : \`Lesson Recap: \${data.lessonTitle || 'Your Lesson'}\`,
    lesson_cancelled: () => 'Lesson Cancelled',
  };
`;

  it('reads both locales, placeholders and English-only subjects', () => {
    expect(parseSubjects(src)).toEqual({
      lesson_reminder_24h: { pl: 'Przypomnienie', en: 'Upcoming Lesson Reminder' },
      lesson_recap: { pl: 'Podsumowanie: {lessonTitle}', en: 'Lesson Recap: {lessonTitle}' },
      lesson_cancelled: { pl: null, en: 'Lesson Cancelled' },
    });
  });
});
