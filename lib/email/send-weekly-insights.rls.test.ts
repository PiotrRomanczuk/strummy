/**
 * Who gets the weekly insights mail, on the real database: open accounts of
 * teachers and admins, without the demo cohort and without the AI coach (a
 * teacher nobody signs in as), each with their own numbers.
 *
 * Only SMTP is faked. The job writes to every teacher in the database; nothing
 * leaves, and only the mails to this suite's accounts are looked at.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  type RlsRole,
} from '@/lib/testing/rls';

import { sendWeeklyInsights } from './send-weekly-insights';

type Mail = { to: string; html: string };
const mockMails: Mail[] = [];

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: Mail) => void mockMails.push(mail) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.test',
  MAIL_REPLY_TO: 'owner@example.test',
}));

/** Everybody the job could pick, and whether it should. */
const PEOPLE: [who: string, role: RlsRole, profile: Record<string, unknown>, isMailed: boolean][] =
  [
    ['a teacher', 'teacher', {}, true],
    ['another teacher', 'teacher', {}, true],
    ['an admin who does not teach', 'admin', {}, true],
    ['a demo teacher', 'teacher', { is_development: true }, false],
    ['a deactivated teacher', 'teacher', { is_active: false }, false],
    ['a teacher nobody signs in as', 'teacher', { is_shadow: true }, false],
    ['a student', 'student', {}, false],
  ];

describeIfRls('weekly insights mail', () => {
  const db = createServiceClient();
  const tag = `insights-${Date.now().toString(36)}`;
  const people = new Map<string, Awaited<ReturnType<typeof createRlsUser>>>();

  const mailsTo = (who: string) => mockMails.filter((mail) => mail.to === people.get(who)!.email);

  const seedHomework = (teacher: string, title: string) =>
    seedRow(db, 'assignments', {
      teacher_id: people.get(teacher)!.id,
      student_id: people.get('a student')!.id,
      title,
      due_date: '2026-01-10',
    });

  beforeAll(async () => {
    actAsAnonymous(); // points the app at the test stack; a cron has no session
    for (const [index, [who, role, profile]] of PEOPLE.entries()) {
      const open = { is_development: false, ...profile };
      people.set(who, await createRlsUser(db, role, `p${index}-${tag}`, open));
    }
    await seedHomework('a teacher', 'Scales in thirds');
    await seedHomework('another teacher', 'Barre chords');

    await sendWeeklyInsights();
  }, 120_000);

  afterAll(async () => {
    const failures: string[] = [];
    for (const { userId } of people.values()) {
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error) failures.push(error.message);
    }
    if (failures.length > 0) throw new Error(`cleanup failed: ${failures.join(', ')}`);
  });

  it.each(PEOPLE)('%s', (who, _role, _profile, isMailed) => {
    expect(mailsTo(who)).toHaveLength(isMailed ? 1 : 0);
  });

  it('each mail holds the homework of its own teacher only', () => {
    const [own] = mailsTo('a teacher');
    const [others] = mailsTo('another teacher');

    expect(own.html).toContain('Scales in thirds');
    expect(own.html).not.toContain('Barre chords');
    expect(others.html).toContain('Barre chords');
    expect(others.html).not.toContain('Scales in thirds');
  });
});
