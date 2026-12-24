import { containsFilter, participantFilter } from './filter-pattern';

type Condition = { column: string; operator: string; value: string };

/**
 * Reads an `or()` argument the way PostgREST does (`pLogicSingleVal`, `pQuotedValue`): `column.operator."value"`,
 * where `\x` inside the quotes stands for `x`. Anything outside the quotes that is not such a condition throws.
 */
function readFilter(filter: string | null): Condition[] {
  const conditions: Condition[] = [];
  let rest = filter ?? '';
  while (rest) {
    const next = /^(\w+)\.(\w+)\."((?:[^"\\]|\\[^])*)"(?:,(?=.)|$)/.exec(rest);
    if (!next) throw new Error(`not a quoted condition: ${rest}`);
    const [whole, column, operator, quoted] = next;
    conditions.push({ column, operator, value: quoted.replace(/\\([^])/g, '$1') });
    rest = rest.slice(whole.length);
  }
  return conditions;
}

const literal = (column: string, text: string): Condition => ({
  column,
  operator: 'imatch',
  // Postgres reads everything after `***=` as plain text, not as a pattern.
  value: `***=${text}`,
});

describe('containsFilter', () => {
  it('asks whether any of the columns contains the text', () => {
    expect(containsFilter(['title', 'author'], 'Wonderwall')).toBe(
      'title.imatch."***=Wonderwall",author.imatch."***=Wonderwall"'
    );
    expect(containsFilter(['full_name'], 'Anna')).toBe('full_name.imatch."***=Anna"');
  });

  it.each([
    'Mr. Brightside',
    'jan_kowalski@example.com',
    'Zażółć gęślą jaźń',
    "Sweet Child O' Mine",
    'Hey, Jude',
    'Sweet Home Alabama (live)',
    'the "best" of',
    'back\\slash',
    '100%',
    'F**k You',
    '🎸 & 🥁',
    '2 + 2 = [4]?',
  ])('keeps %p exactly as it was typed', (text) => {
    expect(readFilter(containsFilter(['title', 'author'], text))).toEqual([
      literal('title', text),
      literal('author', text),
    ]);
  });

  it('trims the text and keeps the spaces inside it', () => {
    expect(readFilter(containsFilter(['title'], '  \t Hey  Jude \n '))).toEqual([
      literal('title', 'Hey  Jude'),
    ]);
  });

  it.each([null, undefined, '', '   ', '\n\t', '\0', ' \0 '])(
    'is null for %p: there is nothing to search for, so the caller skips the filter',
    (input) => {
      expect(containsFilter(['title'], input)).toBeNull();
    }
  );

  it('keeps the first 100 characters and never half of an emoji', () => {
    const [letters] = readFilter(containsFilter(['title'], 'a'.repeat(150)));
    const [emoji] = readFilter(containsFilter(['title'], '🎸'.repeat(150)));

    expect(letters.value).toBe(`***=${'a'.repeat(100)}`);
    expect(emoji.value).toBe(`***=${'🎸'.repeat(100)}`);
  });
});

describe('participantFilter', () => {
  const id = '3f2b1c9e-8a47-4d1b-9c55-0a1b2c3d4e5f';

  it('builds the student-or-teacher condition for a UUID', () => {
    expect(participantFilter(id)).toBe(`student_id.eq.${id},teacher_id.eq.${id}`);
  });

  it.each(['', 'abc', `${id},id.gt.0`, `${id})`, 'x'.repeat(36)])('refuses %p', (value) => {
    expect(participantFilter(value)).toBeNull();
  });
});
