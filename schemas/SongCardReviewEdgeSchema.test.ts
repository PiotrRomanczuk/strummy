import { ReviewPatchSchema, SongCardReviewRowSchema } from './SongCardReviewSchema';

const STRUM = 'dudu............';

describe('ReviewPatchSchema: approve', () => {
  it.each([
    [{ kind: 'approve', group: 'verse:I-V', isApproved: true }, true],
    [{ kind: 'approve', group: 'verse:I-V', isApproved: false }, true],
    [{ kind: 'approve', group: 'g', isApproved: 'true' }, false],
    [{ kind: 'approve', group: 'g', isApproved: 1 }, false],
    [{ kind: 'approve', group: 'g', isApproved: null }, false],
    [{ kind: 'approve', group: 'g' }, false],
    [{ kind: 'approve', isApproved: true }, false],
    [{ kind: 'approve', group: '', isApproved: true }, false],
    [{ kind: 'approve', group: 'g'.repeat(80), isApproved: true }, true],
    [{ kind: 'approve', group: 'g'.repeat(81), isApproved: true }, false],
    [{ kind: 'approve', group: 'zażółć:gęślą 😀', isApproved: true }, true],
    [{ kind: 'approve', group: 5, isApproved: true }, false],
  ])('%j is valid: %s', (input, expected) => {
    expect(ReviewPatchSchema.safeParse(input).success).toBe(expected);
  });
});

describe('ReviewPatchSchema: strum', () => {
  it.each([
    [STRUM, true],
    ['d'.repeat(16), true],
    ['u'.repeat(16), true],
    ['m'.repeat(16), true],
    ['.'.repeat(16), true],
    ['d'.repeat(15), false],
    ['d'.repeat(17), false],
    ['', false],
    ['D'.repeat(16), false],
    ['x'.repeat(16), false],
    ['d'.repeat(15) + ' ', false],
    ['d'.repeat(16) + '\n', false],
    ['\nd' + 'd'.repeat(15), false],
    ['ą'.repeat(16), false],
    ['😀'.repeat(8), false],
    [null, true],
    [undefined, false],
    [16, false],
  ])('code %j is valid: %s', (code, expected) => {
    expect(ReviewPatchSchema.safeParse({ kind: 'strum', group: 'g', code }).success).toBe(expected);
  });

  it('needs a group', () => {
    expect(ReviewPatchSchema.safeParse({ kind: 'strum', code: STRUM }).success).toBe(false);
  });
});

describe('ReviewPatchSchema: chord', () => {
  it.each([0, 1, 2000])('accepts bar %p', (bar) => {
    expect(ReviewPatchSchema.safeParse({ kind: 'chord', bar, chord: 'C' }).success).toBe(true);
  });

  it.each([-1, 2001, 0.5, '3', null, undefined, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects bar %p',
    (bar) => {
      expect(ReviewPatchSchema.safeParse({ kind: 'chord', bar, chord: 'C' }).success).toBe(false);
    }
  );

  it.each([
    'A',
    'Bb',
    'C#',
    'F#m',
    'Cmaj7/B',
    'Em7',
    'G+',
    'D(add9)',
    'Gsus4',
    'E#',
    'Cb',
    'Bdim7',
    'C' + 'a'.repeat(10),
  ])('accepts the chord %p', (chord) => {
    expect(ReviewPatchSchema.safeParse({ kind: 'chord', bar: 0, chord }).success).toBe(true);
  });

  it.each([
    ['', 'empty'],
    [' ', 'a space'],
    ['H', 'Polish B'],
    ['N', 'no chord'],
    ['N.C.', 'N.C.'],
    ['x', 'x'],
    ['%', 'repeat sign'],
    ['|', 'bar line'],
    ['(G)', 'a bracketed chord'],
    ['c', 'lower case root'],
    [' C', 'leading space'],
    ['C ', 'trailing space'],
    ['C\n', 'trailing newline'],
    ['C' + 'a'.repeat(11), 'a suffix of 11 characters'],
    ['C'.repeat(10_000), '10 000 characters'],
    ['Cż', 'a Polish letter'],
    ['C😀', 'an emoji'],
    ['C;DROP', 'a semicolon'],
    ['C<b>', 'markup'],
    [5, 'a number'],
  ])('rejects the chord %p (%s)', (chord) => {
    expect(ReviewPatchSchema.safeParse({ kind: 'chord', bar: 0, chord }).success).toBe(false);
  });

  it('accepts null to clear an edit but not a missing chord', () => {
    expect(ReviewPatchSchema.safeParse({ kind: 'chord', bar: 0, chord: null }).success).toBe(true);
    expect(ReviewPatchSchema.safeParse({ kind: 'chord', bar: 0 }).success).toBe(false);
  });
});

describe('ReviewPatchSchema: shape', () => {
  it.each([
    null,
    undefined,
    'approve',
    5,
    [],
    {},
    { kind: 'delete' },
    { kind: 'APPROVE', group: 'g', isApproved: true },
    { kind: null },
  ])('rejects %j', (input) => {
    expect(ReviewPatchSchema.safeParse(input).success).toBe(false);
  });

  it('does not let fields of another kind through', () => {
    const result = ReviewPatchSchema.safeParse({
      kind: 'approve',
      group: 'g',
      isApproved: true,
      bar: 3,
      chord: 'C',
      role: 'admin',
    });
    expect(result.success && Object.keys(result.data).sort()).toEqual([
      'group',
      'isApproved',
      'kind',
    ]);
  });
});

describe('SongCardReviewRowSchema', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    recording_url: 'https://example.com/v',
    approved_groups: [],
    strums: {},
    chord_edits: {},
    ...over,
  });

  it('accepts an empty review and a full one', () => {
    expect(SongCardReviewRowSchema.safeParse(row()).success).toBe(true);
    expect(
      SongCardReviewRowSchema.safeParse(
        row({
          approved_groups: ['a', 'b'],
          strums: { a: STRUM },
          chord_edits: { 0: 'C', 12: 'F#m' },
        })
      ).success
    ).toBe(true);
  });

  it.each(['0', '7', '1999', '0001'])('accepts the bar key %p', (key) => {
    expect(SongCardReviewRowSchema.safeParse(row({ chord_edits: { [key]: 'C' } })).success).toBe(
      true
    );
  });

  it.each(['-1', '1.5', 'a', '', ' 1', '1 ', '1e3', '٣'])('rejects the bar key %p', (key) => {
    expect(SongCardReviewRowSchema.safeParse(row({ chord_edits: { [key]: 'C' } })).success).toBe(
      false
    );
  });

  it('rejects a chord edit or a strum that would not pass as a patch', () => {
    expect(SongCardReviewRowSchema.safeParse(row({ chord_edits: { 1: 'H' } })).success).toBe(false);
    expect(SongCardReviewRowSchema.safeParse(row({ strums: { g: 'dudu' } })).success).toBe(false);
    expect(
      SongCardReviewRowSchema.safeParse(row({ strums: { ['g'.repeat(81)]: STRUM } })).success
    ).toBe(false);
    expect(SongCardReviewRowSchema.safeParse(row({ approved_groups: [''] })).success).toBe(false);
  });

  it.each(['recording_url', 'approved_groups', 'strums', 'chord_edits'])('needs %s', (field) => {
    const { [field]: _removed, ...rest } = row();
    expect(SongCardReviewRowSchema.safeParse(rest).success).toBe(false);
  });

  it.each([
    ['null groups', { approved_groups: null }],
    ['groups as text', { approved_groups: 'a' }],
    ['null strums', { strums: null }],
    ['a list of strums', { strums: [STRUM] }],
    ['null chord edits', { chord_edits: null }],
    ['a null recording url', { recording_url: null }],
  ])('rejects %s', (_name, over) => {
    expect(SongCardReviewRowSchema.safeParse(row(over)).success).toBe(false);
  });
});
