import { studentIntakePayload } from './student-fields.helpers';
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
    const payload = studentIntakePayload(empty, filled);
    for (const key of CLEARABLE) expect(payload[key]).toBeNull();
  });

  it('edit: whitespace only counts as cleared', () => {
    const blank = { ...filled, parentName: '   ', goals: '\n ', lessonRate: ' ' };
    const payload = studentIntakePayload(blank, filled);
    expect(payload.parentName).toBeNull();
    expect(payload.goals).toBeNull();
    expect(payload.lessonRate).toBeNull();
  });

  it('edit: an untouched field is sent as its value, an untouched empty one stays absent', () => {
    expect(studentIntakePayload(filled, filled)).toMatchObject({
      parentName: 'Guardian',
      lessonTimeLocal: '16:00',
      lessonRate: 120,
      goals: 'Play a song',
    });
    const payload = studentIntakePayload(empty, empty);
    for (const key of CLEARABLE) expect(payload[key]).toBeUndefined();
  });

  it('edit: a changed value is sent trimmed', () => {
    expect(studentIntakePayload({ ...filled, parentName: ' New ' }, filled).parentName).toBe('New');
  });

  it('create (no initial values): an empty field is left out, never null', () => {
    const payload = studentIntakePayload(empty);
    for (const key of CLEARABLE) expect(payload[key]).toBeUndefined();
  });
});
