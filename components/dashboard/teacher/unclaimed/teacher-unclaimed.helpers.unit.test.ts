import type { UnclaimedStudent } from '@/lib/services/teacher-dashboard-accounts-queries';

import { unclaimedRows } from './teacher-unclaimed.helpers';

const student = (studentId: string, over: Partial<UnclaimedStudent> = {}): UnclaimedStudent => ({
  studentId,
  name: studentId,
  inviteAddress: `${studentId}@example.com`,
  isResend: false,
  state: 'not_invited',
  ...over,
});
const reasons = (students: UnclaimedStudent[], met: string[] = []) =>
  unclaimedRows(
    students,
    met.map((studentId) => ({ studentId }))
  ).map((row) => [row.studentId, row.reason]);

describe('unclaimedRows', () => {
  it('puts a student after their first lesson first, then by what the teacher can do', () => {
    const students = [
      student('no-address', { inviteAddress: null }),
      student('waiting', { state: 'sent', isResend: true }),
      student('signed-up', { isResend: true }),
      student('new'),
      student('expired', { state: 'expired', isResend: true }),
      student('met'),
    ];
    expect(reasons(students, ['met'])).toEqual([
      ['met', 'afterFirstLesson'],
      ['expired', 'expired'],
      ['new', 'notInvited'],
      ['signed-up', 'neverSignedIn'],
      ['waiting', 'sent'],
      ['no-address', 'noAddress'],
    ]);
  });

  it('says what is missing now: an invitation already sent, or no address, wins over the first lesson', () => {
    const students = [
      student('invited', { state: 'sent', isResend: true }),
      student('late', { state: 'expired', isResend: true }),
      student('unreachable', { inviteAddress: null }),
    ];
    expect(reasons(students, ['invited', 'late', 'unreachable'])).toEqual([
      ['late', 'expired'],
      ['invited', 'sent'],
      ['unreachable', 'noAddress'],
    ]);
  });

  it('sorts names the Polish way within a group, a nameless student included', () => {
    const students = ['Zofia', 'Łucja', 'Ola', 'Lena', 'Ćwiek'].map((name) => student(name));
    const names = unclaimedRows([...students, student('x', { name: null })]).map((row) => row.name);
    expect(names).toEqual([null, 'Ćwiek', 'Lena', 'Łucja', 'Ola', 'Zofia']);
  });

  it('shows nobody who is not in the list, whatever the first lessons say', () => {
    expect(reasons([], ['claimed-since'])).toEqual([]);
  });
});
