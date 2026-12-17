import {
  CalcomCancelPayloadSchema,
  CalcomReschedulePayloadSchema,
  CalcomTeacherProfileIdSchema,
  parseCalcomEmail,
} from '../CalcomWebhookSchema';

describe('parseCalcomEmail: edges', () => {
  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 12345],
    ['a list', ['a@example.com']],
    ['an object', { email: 'a@example.com' }],
    ['an empty string', ''],
    ['only spaces', '   '],
    ['two addresses separated by a comma', 'a@example.com,b@example.com'],
    ['a comma in the local part', 'a,b@example.com'],
    ['brackets in the local part', 'a(b)@example.com'],
    ['a space inside', 'a b@example.com'],
    ['a star', 'a*b@example.com'],
    ['a percent sign in the local part', 'a%b@example.com'],
    ['no domain', 'ada@'],
    ['no at sign', 'ada.example.com'],
    ['255 characters', `${'x'.repeat(243)}@example.com`],
    ['10 000 characters', `${'x'.repeat(10_000)}@example.com`],
  ])('rejects %s', (_label, raw) => {
    expect(parseCalcomEmail(raw)).toBeNull();
  });

  it.each([
    ['upper case', 'ADA@Example.COM', 'ada@example.com'],
    ['surrounding spaces and a newline', '  ada@example.com \n', 'ada@example.com'],
    ['a +tag, kept as written', 'Ada+Lekcje@example.com', 'ada+lekcje@example.com'],
    ['a dot in the local part', 'ada.lovelace@example.com', 'ada.lovelace@example.com'],
  ])('normalises %s', (_label, raw, expected) => {
    expect(parseCalcomEmail(raw)).toBe(expected);
  });
});

describe('CalcomCancelPayloadSchema: edges', () => {
  it.each([
    ['no uid', {}],
    ['an empty uid', { uid: '' }],
    ['a whitespace-only uid', { uid: '   ' }],
    ['a numeric uid', { uid: 12345 }],
    ['a uid of 256 characters', { uid: 'u'.repeat(256) }],
    ['an array instead of an object', [{ uid: 'abc' }]],
    ['a string instead of an object', 'abc'],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s', (_label, body) => {
    expect(CalcomCancelPayloadSchema.safeParse(body).success).toBe(false);
  });

  it('accepts a 255-character uid, trims it and drops unknown fields', () => {
    const parsed = CalcomCancelPayloadSchema.safeParse({
      uid: ` ${'u'.repeat(255)} `,
      extra: '👍',
    });
    expect(parsed.success && parsed.data).toEqual({ uid: 'u'.repeat(255) });
  });
});

describe('CalcomReschedulePayloadSchema: edges', () => {
  const base = { uid: 'new', rescheduleUid: 'old', startTime: '2026-12-10T16:00:00Z' };

  it.each([
    ['Z', '2026-12-10T16:00:00Z'],
    ['an offset', '2026-12-10T17:00:00+01:00'],
    ['milliseconds', '2026-12-10T16:00:00.123Z'],
    ['a leap day', '2028-02-29T10:00:00Z'],
    ['a time that does not exist in Warsaw (02:30 on 2026-03-29)', '2026-03-29T02:30:00+01:00'],
    ['the year 0001', '0001-01-01T00:00:00Z'],
    ['the year 9999', '9999-12-31T23:59:59Z'],
  ])('accepts a start time with %s', (_label, startTime) => {
    expect(CalcomReschedulePayloadSchema.safeParse({ ...base, startTime }).success).toBe(true);
  });

  it.each([
    ['a date without time', '2026-12-10'],
    ['no zone given', '2026-12-10T16:00:00'],
    ['a 13th month', '2026-13-01T10:00:00Z'],
    ['29 February in a common year', '2027-02-29T10:00:00Z'],
    ['an empty string', ''],
    ['words', 'next tuesday'],
  ])('rejects a start time that is %s', (_label, startTime) => {
    expect(CalcomReschedulePayloadSchema.safeParse({ ...base, startTime }).success).toBe(false);
  });

  it.each([
    ['no rescheduleUid', { uid: 'new', startTime: base.startTime }],
    ['no uid', { rescheduleUid: 'old', startTime: base.startTime }],
    ['no startTime', { uid: 'new', rescheduleUid: 'old' }],
    ['a null endTime', { ...base, endTime: null }],
    ['an empty endTime', { ...base, endTime: '' }],
    ['a numeric startTime', { ...base, startTime: 1_765_000_000_000 }],
  ])('rejects a payload with %s', (_label, body) => {
    expect(CalcomReschedulePayloadSchema.safeParse(body).success).toBe(false);
  });

  it('takes an end time that is before the start (the schema checks format, not order)', () => {
    const parsed = CalcomReschedulePayloadSchema.safeParse({
      ...base,
      endTime: '2026-12-10T15:00:00Z',
    });
    expect(parsed.success).toBe(true);
  });
});

describe('CalcomTeacherProfileIdSchema: edges', () => {
  it.each([
    ['empty', ''],
    ['not a uuid', 'teacher'],
    ['a uuid with a space', ' 11111111-1111-4111-8111-111111111111'],
    ['a uuid missing a group', '11111111-1111-4111-8111'],
    ['undefined', undefined],
    ['a number', 7],
  ])('rejects %s', (_label, raw) => {
    expect(CalcomTeacherProfileIdSchema.safeParse(raw).success).toBe(false);
  });

  it('accepts a version-4 uuid in upper case', () => {
    expect(
      CalcomTeacherProfileIdSchema.safeParse('11111111-1111-4111-8111-111111111111'.toUpperCase())
        .success
    ).toBe(true);
  });
});
