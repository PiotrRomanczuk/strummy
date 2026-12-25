/**
 * @jest-environment node
 *
 * Edge cases of the PostgREST filter helpers (basic cases: filter-pattern.test.ts). What PostgREST and Postgres
 * really answer to the same terms is in filter-pattern.rls.test.ts.
 *
 * The output of containsFilter goes into `.or()`, so typed text must never leave its pair of quotes: outside them
 * `,` starts the next condition and `(` `)` group; inside them only `"` and `\` mean anything, and both are escaped.
 */
import { containsFilter, participantFilter } from './filter-pattern';

/** The value of a one-column filter as PostgREST reads it; null when the text got out of its quotes. */
const valueOf = (filter: string | null): string | null => {
  const quoted = /^title\.imatch\."((?:[^"\\]|\\[^])*)"$/.exec(filter ?? '');
  return quoted && quoted[1].replace(/\\([^])/g, '$1');
};

describe('containsFilter — hostile text stays one plain value', () => {
  it.each([
    ['another condition', 'x,id.gt.0'],
    ['an and( group with two conditions', 'x,and(role.eq.admin,id.gt.0)'],
    ['a closing quote and a condition', 'x",id.gt.0,title.eq."'],
    ['escaped quotes around a condition', '\\",id.gt.0,title.eq.\\"'],
    ['a closing quote, a closing bracket and a new or(', 'x"),or(id.not.is.null'],
    ['a backslash that would escape the closing quote', 'x\\'],
    ['an odd run of backslashes before a quote', '\\\\\\"'],
    ['a newline before a condition', 'x\n,id.gt.0'],
    ['the marker of literal text itself', '***=(a|b)'],
    ['regular expression options', '(?i)(a+)+$'],
  ])('%s', (_label, input) => {
    expect(valueOf(containsFilter(['title'], input))).toBe(`***=${input}`);
  });

  it('every printable character, alone and between letters', () => {
    for (let code = 33; code < 127; code++) {
      const char = String.fromCharCode(code);
      for (const text of [char, `a${char}b`, `${char}${char}`]) {
        expect(valueOf(containsFilter(['title'], text))).toBe(`***=${text}`);
      }
    }
  });

  it('10 000 quotes and backslashes: cut to 100 characters, all of them escaped', () => {
    const input = '"\\'.repeat(5_000);
    expect(valueOf(containsFilter(['title'], input))).toBe(`***=${input.slice(0, 100)}`);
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
