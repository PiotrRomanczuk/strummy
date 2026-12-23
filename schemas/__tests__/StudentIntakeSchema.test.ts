import {
  StudentIntakeFieldsSchema,
  toProfileColumns,
  type StudentIntakeFields,
} from '../StudentIntakeSchema';

describe('StudentIntakeFieldsSchema', () => {
  it('accepts a fully-populated intake object', () => {
    const parsed = StudentIntakeFieldsSchema.safeParse({
      instrument: 'Guitar',
      skillLevel: 'intermediate',
      startDate: '2026-04-23',
      avatarColor: '#c89523',
      parentName: 'Karen Johnson',
      parentEmail: 'karen@example.com',
      lessonDayOfWeek: 4,
      lessonTimeLocal: '16:00',
      lessonDurationMinutes: 45,
      lessonRate: 65,
      billingCycle: 'monthly',
    });
    expect(parsed.success).toBe(true);
  });

  // Onboarding ("A few months in") and the Cal.com intake write 'novice', and the DB
  // CHECK allows it (20260730120000). The edit form re-sends whatever is stored, so
  // the schema must accept every level the DB can hold or saving a role fails with
  // "Invalid request body".
  it.each(['beginner', 'novice', 'intermediate', 'advanced'])(
    'accepts the stored skill level %s',
    (skillLevel) => {
      expect(StudentIntakeFieldsSchema.safeParse({ skillLevel }).success).toBe(true);
    }
  );

  it('rejects an out-of-range skill level and a bad billing cycle', () => {
    expect(StudentIntakeFieldsSchema.safeParse({ skillLevel: 'expert' }).success).toBe(false);
    expect(StudentIntakeFieldsSchema.safeParse({ billingCycle: 'annual' }).success).toBe(false);
  });

  it('rejects a malformed start date and avatar colour', () => {
    expect(StudentIntakeFieldsSchema.safeParse({ startDate: '04/23/2026' }).success).toBe(false);
    expect(StudentIntakeFieldsSchema.safeParse({ avatarColor: 'gold' }).success).toBe(false);
  });

  it('rejects a negative rate and an invalid parent email', () => {
    expect(StudentIntakeFieldsSchema.safeParse({ lessonRate: -5 }).success).toBe(false);
    expect(StudentIntakeFieldsSchema.safeParse({ parentEmail: 'not-an-email' }).success).toBe(
      false
    );
  });

  it('rejects an out-of-range weekday and a non-HH:MM time', () => {
    expect(StudentIntakeFieldsSchema.safeParse({ lessonDayOfWeek: 0 }).success).toBe(false);
    expect(StudentIntakeFieldsSchema.safeParse({ lessonDayOfWeek: 8 }).success).toBe(false);
    expect(StudentIntakeFieldsSchema.safeParse({ lessonTimeLocal: '4:00 PM' }).success).toBe(false);
    expect(StudentIntakeFieldsSchema.safeParse({ lessonTimeLocal: '25:00' }).success).toBe(false);
  });

  it('accepts a null weekday and an empty time', () => {
    expect(StudentIntakeFieldsSchema.safeParse({ lessonDayOfWeek: null }).success).toBe(true);
    expect(StudentIntakeFieldsSchema.safeParse({ lessonTimeLocal: '' }).success).toBe(true);
  });
});

describe('toProfileColumns', () => {
  it('maps camelCase intake fields to snake_case columns and goals to notes', () => {
    const fields: StudentIntakeFields & { goals?: string } = {
      instrument: 'Bass',
      skillLevel: 'advanced',
      startDate: '2026-01-02',
      avatarColor: '#3a7d3a',
      parentName: 'Karen',
      parentEmail: 'karen@example.com',
      lessonDayOfWeek: 1,
      lessonTimeLocal: '17:00',
      lessonDurationMinutes: 60,
      lessonRate: 90,
      billingCycle: 'weekly',
      goals: 'Play at a wedding',
    };
    expect(toProfileColumns(fields)).toEqual({
      instrument: 'Bass',
      skill_level: 'advanced',
      start_date: '2026-01-02',
      avatar_color: '#3a7d3a',
      parent_name: 'Karen',
      parent_email: 'karen@example.com',
      lesson_day_of_week: 1,
      lesson_time_local: '17:00',
      lesson_duration_minutes: 60,
      lesson_rate: 90,
      billing_cycle: 'weekly',
      notes: 'Play at a wedding',
    });
  });

  it('omits undefined, null, and blank values so partial saves never clobber columns', () => {
    expect(
      toProfileColumns({
        instrument: 'Guitar',
        parentName: '',
        goals: '   ',
        lessonDayOfWeek: null,
        lessonTimeLocal: '',
      })
    ).toEqual({
      instrument: 'Guitar',
    });
  });
});

describe('clearing a field (null)', () => {
  const CLEARABLE = [
    'instrument',
    'startDate',
    'avatarColor',
    'parentName',
    'parentEmail',
    'lessonTimeLocal',
    'lessonRate',
  ] as const;

  it('the schema accepts null for every clearable field', () => {
    const input = Object.fromEntries(CLEARABLE.map((k) => [k, null]));
    expect(StudentIntakeFieldsSchema.safeParse(input).success).toBe(true);
  });

  it('toProfileColumns turns null into a null column, and goals into an empty note', () => {
    expect(
      toProfileColumns({
        instrument: null,
        startDate: null,
        avatarColor: null,
        parentName: null,
        parentEmail: null,
        lessonTimeLocal: null,
        lessonRate: null,
        goals: null,
      })
    ).toEqual({
      instrument: null,
      start_date: null,
      avatar_color: null,
      parent_name: null,
      parent_email: null,
      lesson_time_local: null,
      lesson_rate: null,
      notes: '',
    });
  });

  it('absent fields stay absent', () => {
    expect(toProfileColumns({})).toEqual({});
  });
});
