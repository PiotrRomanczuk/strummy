/**
 * @jest-environment node
 *
 * Edge cases of the PostgREST filter helpers (basic cases: filter-pattern.test.ts).
 * The output of containsPattern is interpolated into `.or('col.ilike.<here>,…')`,
 * so user text must never contain what PostgREST reads as structure there:
 * `,` (next condition), `(` `)` (grouping), `"` `\` (quoting), and must not
 * add LIKE wildcards of its own (`%`, `_`).
 */
import { containsPattern, participantFilter } from './filter-pattern';

const STRUCTURE = /[,()"\\%_]/;
const inner = (pattern: string) => pattern.slice(1, -1);

describe('containsPattern — hostile input stays a plain value', () => {
  it.each([
    ['an and( group with two conditions', 'x,and(role.eq.admin,id.gt.0)'],
    ['escaped quotes around a condition', '\\",id.gt.0,title.eq.\\"'],
    ['a newline before a condition', 'x\n,id.gt.0'],
  ])('leaves no structure in %s', (_label, input) => {
    const pattern = containsPattern(input);
    expect(pattern.startsWith('%') && pattern.endsWith('%')).toBe(true);
    expect(inner(pattern)).not.toMatch(STRUCTURE);
  });

  it('keeps Polish letters and an emoji as data', () => {
    expect(containsPattern('Zażółć gęślą 🎸')).toBe('%Zażółć gęślą 🎸%');
  });

  it('turns an empty search into match-all, so callers must skip an empty filter', () => {
    expect(containsPattern('')).toBe('%%');
  });

  it('handles a 10 000-character string of structure characters', () => {
    const input = ',()"\\%_'.repeat(1_430);
    expect(containsPattern(input)).toBe('%%');
    expect(containsPattern(`${input}x`.repeat(2))).toBe('%xx%');
  });
});

describe('participantFilter — only a bare UUID becomes a filter', () => {
  const id = '3f2b1c9e-8a47-4d1b-9c55-0a1b2c3d4e5f';

  it('accepts an upper-case UUID and still builds exactly two conditions', () => {
    const upper = id.toUpperCase();
    const filter = participantFilter(upper);

    expect(filter).toBe(`student_id.eq.${upper},teacher_id.eq.${upper}`);
    expect(filter?.split(',')).toHaveLength(2);
    expect(filter).not.toMatch(/[()"\\]/);
  });

  it.each([
    ['a trailing newline', `${id}\n`],
    ['full-width digits', id.replace(/[0-9]/g, (d) => String.fromCharCode(0xff10 + Number(d)))],
    ['10 000 characters', id.repeat(278)],
  ])('refuses %s', (_label, value) => {
    expect(participantFilter(value)).toBeNull();
  });
});
