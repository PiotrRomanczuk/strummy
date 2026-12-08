import { randomUUID } from 'crypto';

import {
  DeleteSongSectionSchema,
  SONG_SECTION_TYPES,
  SongSectionInputSchema,
} from './SongSectionSchema';

const base = () => ({
  song_id: randomUUID(),
  section_type: 'verse',
  order_position: 0,
});

const parse = (over: Record<string, unknown> = {}) =>
  SongSectionInputSchema.safeParse({ ...base(), ...over });

describe('SongSectionInputSchema edge cases', () => {
  it.each([...SONG_SECTION_TYPES])('accepts the section type %s', (section_type) => {
    expect(parse({ section_type }).success).toBe(true);
  });

  it.each([
    '',
    'Verse',
    'VERSE',
    ' verse',
    'verse ',
    'refren',
    'pre_chorus',
    'prechorus',
    'hook',
    'constructor',
    '😀',
  ])('rejects the section type %p', (section_type) => {
    expect(parse({ section_type }).success).toBe(false);
  });

  it.each([
    [undefined, 1],
    [null, 1],
    [1, 1],
    [2, 2],
    [99, 99],
  ])('section_number %p is stored as %p', (section_number, expected) => {
    const result = parse({ section_number });
    expect(result.success && result.data.section_number).toBe(expected);
  });

  it.each([0, -1, 100, 1.5, '3', Number.NaN, Number.POSITIVE_INFINITY, true, []])(
    'rejects section_number %p',
    (value) => {
      expect(parse({ section_number: value }).success).toBe(false);
    }
  );

  it.each([0, 1, 999])('accepts order_position %p', (order_position) => {
    expect(parse({ order_position }).success).toBe(true);
  });

  it.each([-1, 1000, 0.5, '1', null, undefined, Number.NaN, Number.NEGATIVE_INFINITY])(
    'rejects order_position %p',
    (value) => {
      expect(parse({ order_position: value }).success).toBe(false);
    }
  );

  it('defaults chords to an empty list', () => {
    const result = parse();
    expect(result.success && result.data.chords).toEqual([]);
  });

  it('accepts 64 chords of 32 characters and rejects 65 chords, 33 characters or an empty chord', () => {
    expect(parse({ chords: Array(64).fill('C'.repeat(32)) }).success).toBe(true);
    expect(parse({ chords: Array(65).fill('C') }).success).toBe(false);
    expect(parse({ chords: ['C'.repeat(33)] }).success).toBe(false);
    expect(parse({ chords: ['C', ''] }).success).toBe(false);
    expect(parse({ chords: 'C G' }).success).toBe(false);
    expect(parse({ chords: [1] }).success).toBe(false);
  });

  it.each(['lyrics', 'tab_notation', 'notes'])(
    'turns empty, blank or missing %s into null',
    (field) => {
      for (const value of [undefined, null, '', '   ', '\n\t']) {
        const result = parse({ [field]: value });
        expect(result.success && (result.data as Record<string, unknown>)[field]).toBeNull();
      }
    }
  );

  it.each(['lyrics', 'tab_notation', 'notes'])(
    'keeps %s as written, with spaces, Polish letters and emoji',
    (field) => {
      const text = '  Zażółć gęślą jaźń 😀\nline two  ';
      const result = parse({ [field]: text });
      expect(result.success && (result.data as Record<string, unknown>)[field]).toBe(text);
    }
  );

  it.each(['lyrics', 'tab_notation', 'notes'])(
    'accepts 10 000 characters in %s and rejects 10 001',
    (field) => {
      expect(parse({ [field]: 'a'.repeat(10_000) }).success).toBe(true);
      expect(parse({ [field]: 'a'.repeat(10_001) }).success).toBe(false);
    }
  );

  it.each(['lyrics', 'tab_notation', 'notes'])('rejects %s that is not text', (field) => {
    expect(parse({ [field]: 5 }).success).toBe(false);
    expect(parse({ [field]: ['a'] }).success).toBe(false);
  });

  it('takes a new section without an id and an existing one with a valid id', () => {
    expect(parse().success).toBe(true);
    expect(parse({ id: randomUUID() }).success).toBe(true);
  });

  it.each([
    '',
    'abc',
    '123',
    'not-a-uuid',
    '00000000-0000-0000-0000-00000000000',
    ' ',
    `${randomUUID()} `,
    `x${randomUUID()}`,
  ])('rejects the id and the song_id %p', (value) => {
    expect(parse({ id: value }).success).toBe(false);
    expect(parse({ song_id: value }).success).toBe(false);
  });

  it('needs a song id and rejects null for it', () => {
    expect(
      SongSectionInputSchema.safeParse({ section_type: 'verse', order_position: 0 }).success
    ).toBe(false);
    expect(parse({ song_id: null }).success).toBe(false);
  });

  it('rejects an id that is null instead of leaving it out', () => {
    expect(parse({ id: null }).success).toBe(false);
  });

  it('drops fields it does not know, so a caller cannot write other columns', () => {
    const result = parse({ user_id: randomUUID(), created_at: '2020-01-01', is_admin: true });
    expect(result.success).toBe(true);
    expect(result.success && Object.keys(result.data)).not.toEqual(
      expect.arrayContaining(['user_id'])
    );
    expect(result.success && 'is_admin' in result.data).toBe(false);
  });

  it.each([null, undefined, 'section', 5, []])('rejects the whole input %p', (input) => {
    expect(SongSectionInputSchema.safeParse(input).success).toBe(false);
  });
});

describe('DeleteSongSectionSchema edge cases', () => {
  it('needs both ids as UUIDs', () => {
    expect(
      DeleteSongSectionSchema.safeParse({ id: randomUUID(), song_id: randomUUID() }).success
    ).toBe(true);
    expect(DeleteSongSectionSchema.safeParse({ id: randomUUID() }).success).toBe(false);
    expect(DeleteSongSectionSchema.safeParse({ song_id: randomUUID() }).success).toBe(false);
    expect(DeleteSongSectionSchema.safeParse({ id: 'x', song_id: randomUUID() }).success).toBe(
      false
    );
    expect(DeleteSongSectionSchema.safeParse({ id: randomUUID(), song_id: '' }).success).toBe(
      false
    );
  });

  it('accepts upper case UUIDs', () => {
    expect(
      DeleteSongSectionSchema.safeParse({
        id: randomUUID().toUpperCase(),
        song_id: randomUUID().toUpperCase(),
      }).success
    ).toBe(true);
  });
});
