import { defaultImportStart, toDateInputValue } from './calendar-import.helpers';

describe('defaultImportStart', () => {
  it('starts on 1 September of this year from September on', () => {
    expect(defaultImportStart(new Date(2026, 8, 1))).toBe('2026-09-01');
    expect(defaultImportStart(new Date(2026, 11, 9))).toBe('2026-09-01');
  });

  it('starts on 1 September of last year before September', () => {
    expect(defaultImportStart(new Date(2026, 7, 31))).toBe('2025-09-01');
    expect(defaultImportStart(new Date(2026, 0, 15))).toBe('2025-09-01');
  });
});

describe('toDateInputValue', () => {
  it('formats the local date with zero padding', () => {
    expect(toDateInputValue(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
