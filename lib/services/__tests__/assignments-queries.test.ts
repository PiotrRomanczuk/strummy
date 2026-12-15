/**
 * Status label/colour helpers of the assignments list. The list query itself
 * runs against the real dev database: assignments-queries.rls.test.ts.
 *
 * @see lib/services/assignments-queries.ts
 */

import enMessages from '@/messages/en.json';
import { assignmentStatusColour, assignmentStatusLabel } from '../assignments-queries';

describe('status label/colour helpers', () => {
  const t = (key: string) => enMessages.Assignments[key as keyof typeof enMessages.Assignments];

  it('maps known statuses and falls back for unknown ones', () => {
    expect(assignmentStatusLabel('overdue', t)).toBe('Overdue');
    expect(assignmentStatusLabel('weird', t)).toBe('weird');
    expect(assignmentStatusColour('completed')).toBe('var(--success)');
    expect(assignmentStatusColour('weird')).toBe('var(--ink-4)');
  });
});
