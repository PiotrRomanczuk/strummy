/**
 * Status label and colour helpers of the assignments list. The list query
 * itself runs on the real database: assignments-list-db.rls.test.ts.
 *
 * @see lib/services/assignments-queries.ts
 */
import enMessages from '@/messages/en.json';
import { assignmentStatusColour, assignmentStatusLabel } from '../assignments-queries';

const t = (key: string) => enMessages.Assignments[key as keyof typeof enMessages.Assignments];

describe('assignmentStatusLabel', () => {
  it.each([
    ['not_started', 'Not started'],
    ['in_progress', 'In progress'],
    ['completed', 'Completed'],
    ['overdue', 'Overdue'],
    ['cancelled', 'Cancelled'],
  ])('%s reads "%s"', (status, label) => {
    expect(assignmentStatusLabel(status, t)).toBe(label);
  });

  it('shows a status it does not know as it is', () => {
    expect(assignmentStatusLabel('paused', t)).toBe('paused');
  });
});

// No screen uses this yet.
describe('assignmentStatusColour', () => {
  it('sets overdue and completed homework apart from homework not started', () => {
    const [notStarted, completed, overdue] = ['not_started', 'completed', 'overdue'].map(
      assignmentStatusColour
    );
    expect(new Set([notStarted, completed, overdue]).size).toBe(3);
  });

  it('gives a status it does not know the colour of homework not started', () => {
    expect(assignmentStatusColour('paused')).toBe(assignmentStatusColour('not_started'));
  });
});
