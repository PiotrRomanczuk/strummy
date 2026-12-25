import en from '@/messages/en.json';
import pl from '@/messages/pl.json';

import { ASSIGNMENT_ACTION_ERRORS } from './assignment-action-errors';

/** Every code an action can return reaches the screen as a sentence, in both languages. */
describe('ASSIGNMENT_ACTION_ERRORS', () => {
  it('has no duplicate codes', () => {
    expect(new Set(ASSIGNMENT_ACTION_ERRORS).size).toBe(ASSIGNMENT_ACTION_ERRORS.length);
  });

  it.each([
    ['en', en],
    ['pl', pl],
  ])('every code has a %s translation under Assignments.actionErrors', (_, messages) => {
    const translations = (messages.Assignments as { actionErrors: Record<string, string> })
      .actionErrors;
    for (const code of ASSIGNMENT_ACTION_ERRORS) {
      expect(translations[code]).toEqual(expect.any(String));
      expect(translations[code].trim()).not.toBe('');
    }
  });
});
