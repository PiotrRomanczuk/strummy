import { isStudentEmailEnabled, isStudentSideMail } from '../student-email-gate';

describe('isStudentEmailEnabled', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env };
    delete process.env.STUDENT_EMAILS_ENABLED;
    delete process.env.STUDENT_EMAIL_TYPES;
  });
  afterAll(() => {
    process.env = env;
  });

  it('blocks student e-mail by default', () => {
    expect(isStudentEmailEnabled('lesson_recap')).toBe(false);
  });

  it('lets everything through with STUDENT_EMAILS_ENABLED=true', () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    expect(isStudentEmailEnabled('assignment_due_reminder')).toBe(true);
  });

  it('lets only the listed types through with STUDENT_EMAIL_TYPES', () => {
    process.env.STUDENT_EMAIL_TYPES = 'lesson_recap, milestone_reached';
    expect(isStudentEmailEnabled('milestone_reached')).toBe(true);
    expect(isStudentEmailEnabled('assignment_due_reminder')).toBe(false);
  });

  it('e-mails only the recap that carries the teacher summary, not the generic queued one', () => {
    process.env.STUDENT_EMAIL_TYPES = 'lesson_recap';
    expect(isStudentEmailEnabled('lesson_recap', { summary: 'Cześć Nina…' })).toBe(true);
    expect(isStudentEmailEnabled('lesson_recap', { notes: 'raw notes' })).toBe(false);
  });
});

describe('isStudentSideMail', () => {
  it('is mail to a student and the copy for a parent', () => {
    expect(isStudentSideMail('lesson_recap', { isStudent: true })).toBe(true);
    expect(isStudentSideMail('lesson_recap', { isStudent: false, isGuardianCopy: true })).toBe(
      true
    );
  });

  it('is a payment request also when a parent pays', () => {
    expect(isStudentSideMail('payment_requested', { isStudent: false })).toBe(true);
    expect(isStudentSideMail('payment_reminder', { isStudent: null })).toBe(true);
  });

  it('is not what a teacher gets', () => {
    expect(isStudentSideMail('payment_received', { isStudent: false })).toBe(false);
  });
});
