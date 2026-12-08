import {
  fileTeacherRequest,
  namesFromMetadata,
  saveStudentPreferences,
  saveTeacherAnswers,
  skillLevelUpdate,
} from './onboarding.helpers';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import type { StudentJourneyData, TeacherStudioData } from '@/types/onboarding';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

type Upsert = { error: { message: string } | null };

/** Upserts answer in order; each is recorded as [table, row]. */
function mockUpserts(answers: Upsert[]) {
  const rows: Array<[string, Record<string, unknown>]> = [];
  const from = (table: string) => ({
    upsert: async (row: Record<string, unknown>) => {
      rows.push([table, row]);
      return answers.shift() ?? { error: null };
    },
  });
  (createAdminClient as jest.Mock).mockReturnValue({ from });
  return rows;
}

const teacher = (over: Partial<TeacherStudioData> = {}): TeacherStudioData => ({
  displayName: 'Ewa',
  instrument: 'gitara',
  yearsExperience: '5',
  studioName: 'Studio',
  tagline: '',
  city: 'Warszawa',
  timezone: 'Europe/Warsaw',
  teaches: ['rock'],
  defaultLessonMinutes: 60,
  guitars: [],
  ...over,
});

const student: StudentJourneyData = {
  skillLevel: 'beginner',
  goals: [],
  dailyGoalMinutes: 0,
  guitars: [],
};

beforeEach(() => jest.clearAllMocks());

describe('saveTeacherAnswers: edges', () => {
  it.each([
    ['5', 5],
    [' 12 ', 12],
    ['0', 0],
    ['7.9', 7],
    ['-3', null],
    ['', null],
    ['   ', null],
    ['abc', null],
    ['Infinity', null],
    ['٣', null],
  ])('stores years of experience %j as %s', async (typed, expected) => {
    const rows = mockUpserts([]);
    await saveTeacherAnswers('p1', teacher({ yearsExperience: typed }));
    expect(rows[0][1].years_experience).toBe(expected);
  });

  it('turns blank text fields into null and trims the rest, keeping Polish letters and emoji', async () => {
    const rows = mockUpserts([]);
    await saveTeacherAnswers(
      'p1',
      teacher({
        displayName: '  Żaneta 🎸 ',
        tagline: '   ',
        studioName: '',
        city: '\n',
        timezone: ' ',
      })
    );
    expect(rows[0][1]).toMatchObject({
      display_name: 'Żaneta 🎸',
      tagline: null,
      studio_name: null,
      city: null,
      timezone: null,
    });
  });

  it('writes no instruments row when there are no guitars', async () => {
    const rows = mockUpserts([]);
    await saveTeacherAnswers('p1', teacher({ guitars: [] }));
    expect(rows.map(([table]) => table)).toEqual(['teacher_settings']);
  });

  it('still saves the instruments when the studio upsert fails, and logs both failures', async () => {
    const rows = mockUpserts([
      { error: { message: 'studio' } },
      { error: { message: 'instruments' } },
    ]);
    await expect(
      saveTeacherAnswers('p1', teacher({ guitars: ['Fender'] }))
    ).resolves.toBeUndefined();
    expect(rows.map(([table]) => table)).toEqual(['teacher_settings', 'user_preferences']);
    expect(logger.error).toHaveBeenCalledTimes(2);
  });
});

describe('saveStudentPreferences: edges', () => {
  it('saves empty goals and a zero daily goal as given, and never writes skill_level', async () => {
    const rows = mockUpserts([]);
    await saveStudentPreferences('p1', student);
    expect(rows[0][0]).toBe('user_preferences');
    expect(rows[0][1]).toMatchObject({ profile_id: 'p1', goals: [], daily_goal_minutes: 0 });
    expect(rows[0][1]).not.toHaveProperty('skill_level');
  });

  it('logs a failed upsert and lets the user carry on', async () => {
    mockUpserts([{ error: { message: 'down' } }]);
    await expect(saveStudentPreferences('p1', student)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalled();
  });
});

describe('fileTeacherRequest: edges', () => {
  const rpc = jest.fn();
  const client = { rpc } as never;
  beforeEach(() => rpc.mockResolvedValue({ error: null }));

  it.each([
    ['undefined', undefined],
    ['empty', ''],
  ])('files nothing when the e-mail is %s', async (_label, email) => {
    await fileTeacherRequest(client, email, teacher());
    expect(rpc).not.toHaveBeenCalled();
  });

  it('falls back to the e-mail as the name and leaves the context out when both are blank', async () => {
    await fileTeacherRequest(
      client,
      'ewa+lekcje@example.com',
      teacher({ displayName: '  ', studioName: ' ' })
    );
    expect(rpc).toHaveBeenCalledWith('submit_teacher_lead', {
      p_full_name: 'ewa+lekcje@example.com',
      p_email: 'ewa+lekcje@example.com',
      p_teaching_context: undefined,
      p_source: 'onboarding',
    });
  });

  it('logs only the message of a failed request', async () => {
    rpc.mockResolvedValue({ error: { message: 'rate limited', details: 'ewa@example.com' } });
    await fileTeacherRequest(client, 'ewa@example.com', teacher());
    expect(logger.error).toHaveBeenCalledWith('[onboarding] teacher request not filed', {
      message: 'rate limited',
    });
  });
});

describe('skillLevelUpdate: edges', () => {
  it.each([
    ['no answer', 'novice', undefined, {}],
    ['the same answer', 'novice', 'novice', {}],
    ['a different answer', 'novice', 'advanced', { skill_level: 'advanced' }],
    ['nothing stored yet', null, 'beginner', { skill_level: 'beginner' }],
    ['an undefined stored value', undefined, 'beginner', { skill_level: 'beginner' }],
    ['an empty stored value', '', 'beginner', { skill_level: 'beginner' }],
  ] as const)('with %s gives %j', (_label, stored, answered, expected) => {
    expect(skillLevelUpdate(stored, answered)).toEqual(expected);
  });
});

describe('namesFromMetadata: edges', () => {
  it.each([
    ['undefined metadata', undefined],
    ['empty metadata', {}],
    ['numbers instead of names', { first_name: 7, last_name: 8 }],
    ['null and blank names', { first_name: null, last_name: '   ' }],
    ['a list instead of text', { first_name: ['Ada'] }],
  ])('gives no names for %s', (_label, metadata) => {
    expect(namesFromMetadata(metadata as Record<string, unknown> | undefined)).toEqual({});
  });

  it('trims, keeps Polish letters and emoji, and ignores unknown fields without changing the input', () => {
    const metadata = Object.freeze({ first_name: ' Żaneta ', last_name: '🎸', role: 'admin' });
    expect(namesFromMetadata(metadata)).toEqual({ first_name: 'Żaneta', last_name: '🎸' });
  });

  it('gives only the name that is present', () => {
    expect(namesFromMetadata({ last_name: 'Nowak' })).toEqual({ last_name: 'Nowak' });
  });
});
