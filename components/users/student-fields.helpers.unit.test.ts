import { StudentIntakeFieldsSchema } from '@/schemas/StudentIntakeSchema';

import {
  isEmptyOrEmail,
  rateOrCleared,
  rateOrUndefined,
  studentIntakePayload,
  validateStudentIntake,
} from './student-fields.helpers';
import type { StudentFormValues } from './student-fields.shared';

const filled: StudentFormValues = {
  fullName: 'Anna',
  instrument: 'Guitar',
  skillLevel: 'beginner',
  startDate: '2026-01-02',
  avatarColor: '#c89523',
  studentEmail: '',
  phone: '',
  parentName: 'Guardian',
  parentEmail: 'guardian@example.test',
  lessonDay: 2,
  lessonTime: '16:00',
  lessonDuration: 45,
  lessonRate: '120',
  billingCycle: 'monthly',
  goals: 'Play a song',
};

const empty: StudentFormValues = {
  ...filled,
  instrument: '',
  startDate: '',
  avatarColor: '',
  parentName: '',
  parentEmail: '',
  lessonTime: '',
  lessonRate: '',
  goals: '',
};

const CLEARABLE = [
  'instrument',
  'startDate',
  'avatarColor',
  'parentName',
  'parentEmail',
  'lessonTimeLocal',
  'lessonRate',
  'goals',
] as const;

describe('studentIntakePayload', () => {
  it('edit: a field that was filled and is now empty is sent as null', () => {
    const payload = studentIntakePayload(empty, true, filled);
    for (const key of CLEARABLE) expect(payload[key]).toBeNull();
  });

  it('leaves the rate and its cycle out for who may not set them', () => {
    const payload = studentIntakePayload(filled, false, filled);
    expect(payload).not.toHaveProperty('lessonRate');
    expect(payload).not.toHaveProperty('billingCycle');
    expect(payload.goals).toBe(filled.goals);
  });

  it('edit: whitespace only counts as cleared', () => {
    const blank = { ...filled, parentName: '   ', goals: '\n ', lessonRate: ' ' };
    const payload = studentIntakePayload(blank, true, filled);
    expect(payload.parentName).toBeNull();
    expect(payload.goals).toBeNull();
    expect(payload.lessonRate).toBeNull();
  });

  it('edit: an untouched field is sent as its value, an untouched empty one stays absent', () => {
    expect(studentIntakePayload(filled, true, filled)).toMatchObject({
      parentName: 'Guardian',
      lessonTimeLocal: '16:00',
      lessonRate: 120,
      goals: 'Play a song',
    });
    const payload = studentIntakePayload(empty, true, empty);
    for (const key of CLEARABLE) expect(payload[key]).toBeUndefined();
  });

  it('edit: a changed value is sent trimmed', () => {
    expect(studentIntakePayload({ ...filled, parentName: ' New ' }, true, filled).parentName).toBe(
      'New'
    );
  });

  it('create (no initial values): an empty field is left out, never null', () => {
    const payload = studentIntakePayload(empty, true);
    for (const key of CLEARABLE) expect(payload[key]).toBeUndefined();
  });
});

describe('rateOrUndefined: what a teacher types as a rate', () => {
  it.each([
    ['120', 120],
    ['120,50', 120.5],
    ['120.50', 120.5],
    ['120,5', 120.5],
    [' 1 200 ', 1200],
    ['1\u00a0200,00 zł', 1200],
    ['0', 0],
    ['0,00', 0],
    ['100000', 100000],
  ])('reads %p', (typed, rate) => {
    expect(rateOrUndefined(typed)).toBe(rate);
  });

  it.each([
    '',
    '   ',
    'abc',
    'ok. 120',
    '-5',
    '120,505',
    '1.200',
    '1 200,50.10',
    ',50',
    '120,',
    '1e3',
    '0x10',
    'Infinity',
    '100000,01',
    '100001',
  ])('does not guess a rate from %p', (typed) => {
    expect(rateOrUndefined(typed)).toBeUndefined();
  });

  it('reads the same amount with a comma, a dot and spaces, for any number of grosze', () => {
    for (const grosze of [1, 9, 10, 99, 100, 101, 1999, 12050, 123456, 9_999_999, 10_000_000]) {
      const whole = Math.floor(grosze / 100);
      const rest = String(grosze % 100).padStart(2, '0');
      const spaced = String(whole).replace(/\B(?=(\d{3})+$)/g, ' ');
      for (const typed of [`${whole},${rest}`, `${whole}.${rest}`, `${spaced},${rest} zł`]) {
        expect([typed, rateOrUndefined(typed)]).toEqual([typed, grosze / 100]);
      }
    }
  });
});

describe('rateOrCleared', () => {
  it('sends the new rate, null for an emptied field and nothing for one never filled', () => {
    expect(rateOrCleared('120,50', '100')).toBe(120.5);
    expect(rateOrCleared(' ', '100')).toBeNull();
    expect(rateOrCleared('', '')).toBeUndefined();
    expect(rateOrCleared('')).toBeUndefined();
  });
});

describe('validateStudentIntake', () => {
  const errorsOf = (over: Partial<StudentFormValues>) =>
    validateStudentIntake({ ...filled, ...over }, (key) => key);

  it('accepts the form as filled in, also without a rate and without addresses', () => {
    expect(errorsOf({})).toEqual({});
    expect(errorsOf({ lessonRate: '', parentEmail: '', studentEmail: '' })).toEqual({});
    expect(errorsOf({ lessonRate: '120,50' })).toEqual({});
  });

  // A rate that is not an amount used to be left out of the save without a word.
  it.each(['sto', '120,505', '-5', '100001'])('stops at the rate %p', (lessonRate) => {
    expect(errorsOf({ lessonRate })).toEqual({ lessonRate: 'fieldsBillingRateInvalid' });
  });

  it.each(['studentEmail', 'parentEmail'] as const)('stops at a bad %s', (field) => {
    expect(errorsOf({ [field]: 'łukasz@example.com' })).toEqual({
      [field]: 'createFormErrorEmailInvalid',
    });
  });
});

describe('isEmptyOrEmail: the form and the API agree on every address', () => {
  it.each([
    'jan.kowalski@example.com',
    'Jan.Kowalski+gitara@Example.com',
    'jan_kowalski@example.co.uk',
    'łukasz@example.com',
    'jan..kowalski@example.com',
    '.jan@example.com',
    'jan@example',
    'jan@example.c',
    'jan@exam_ple.com',
    'jan@example.com.',
    'jan kowalski@example.com',
    'jan@@example.com',
    '"jan"@example.com',
  ])('%s', (address) => {
    const { success } = StudentIntakeFieldsSchema.safeParse({ parentEmail: address });
    expect(isEmptyOrEmail(address)).toBe(success);
    expect(isEmptyOrEmail(` ${address} `)).toBe(success);
  });

  it('takes an empty or blank field as "no address"', () => {
    expect(isEmptyOrEmail('')).toBe(true);
    expect(isEmptyOrEmail('  ')).toBe(true);
  });
});
