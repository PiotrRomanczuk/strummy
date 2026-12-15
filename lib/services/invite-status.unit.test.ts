/**
 * @jest-environment node
 */
import { generateStudentJoinedHtml } from '@/lib/email/templates/student-joined';
import { inviteState, INVITE_LINK_TTL_MS } from './invite-status';

const now = new Date('2026-12-06T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

describe('inviteState', () => {
  it('is not invited without a row or a send', () => {
    expect(inviteState(undefined, now)).toEqual({ kind: 'not_invited' });
    expect(inviteState({ invite_sent_at: null, has_credential: false }, now)).toEqual({
      kind: 'not_invited',
    });
  });

  it('is sent while the link still works, with its expiry', () => {
    expect(inviteState({ invite_sent_at: hoursAgo(2), has_credential: false }, now)).toEqual({
      kind: 'sent',
      sentAt: hoursAgo(2),
      expiresAt: new Date(new Date(hoursAgo(2)).getTime() + INVITE_LINK_TTL_MS).toISOString(),
    });
  });

  it('is expired 24 hours after the send', () => {
    expect(inviteState({ invite_sent_at: hoursAgo(24), has_credential: false }, now)).toEqual({
      kind: 'expired',
      sentAt: hoursAgo(24),
    });
  });

  it('is active once the account holds a credential, whatever the send', () => {
    expect(inviteState({ invite_sent_at: hoursAgo(48), has_credential: true }, now)).toEqual({
      kind: 'active',
    });
  });
});

describe('student joined e-mail', () => {
  it('names the student in the teacher’s language and escapes it', () => {
    const html = generateStudentJoinedHtml({
      teacherName: 'Piotr',
      studentName: 'Ola <b>',
      studentId: 'p-1',
      locale: 'pl',
    });
    expect(html).toContain('Ola &lt;b&gt; dołączył do Strummy');
    expect(html).not.toContain('Ola <b>');
  });

  it('falls back to "your student" without a name', () => {
    const html = generateStudentJoinedHtml({ teacherName: 'Piotr', locale: 'en' });
    expect(html).toContain('Your student joined Strummy');
  });
});
