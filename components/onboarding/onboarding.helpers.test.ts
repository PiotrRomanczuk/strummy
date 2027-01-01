/**
 * Unit tests: onboarding pure helpers.
 *
 * @see components/onboarding/onboarding.helpers.ts
 */
import {
  DEFAULT_STUDENT,
  DEFAULT_TEACHER,
  TEACHER_STEPS,
  TIMEZONE_OPTIONS,
} from './onboarding.constants';
import {
  canAdvanceFrom,
  estimateMinutesLeft,
  estimateSecondsLeft,
  saveErrorKey,
  studioInitials,
  wizardProgress,
} from './onboarding.helpers';

describe('studioInitials', () => {
  it('takes the first + last initial of a multi-word name', () => {
    expect(studioInitials('Gitara Warszawa Studio')).toBe('GS');
  });

  it('takes the first two letters of a single word', () => {
    expect(studioInitials('Riffs')).toBe('RI');
  });

  it('falls back to "ST" for an empty name', () => {
    expect(studioInitials('   ')).toBe('ST');
  });
});

describe('estimateSecondsLeft', () => {
  it('estimates ~60s per remaining step', () => {
    expect(estimateSecondsLeft(5, 1)).toBe(240);
  });

  it('never drops below 1s on the final step', () => {
    expect(estimateSecondsLeft(3, 3)).toBe(1);
  });
});

describe('canAdvanceFrom', () => {
  it('blocks the role step until a role is chosen', () => {
    expect(canAdvanceFrom('role', null, DEFAULT_STUDENT, DEFAULT_TEACHER)).toBe(false);
    expect(canAdvanceFrom('role', 'student', DEFAULT_STUDENT, DEFAULT_TEACHER)).toBe(true);
  });

  it('requires at least one goal on the student journey step', () => {
    expect(canAdvanceFrom('journey', 'student', DEFAULT_STUDENT, DEFAULT_TEACHER)).toBe(false);
    expect(
      canAdvanceFrom(
        'journey',
        'student',
        { ...DEFAULT_STUDENT, goals: ['classics'] },
        DEFAULT_TEACHER
      )
    ).toBe(true);
  });

  it('requires a name on the teacher about step', () => {
    expect(canAdvanceFrom('about', 'teacher', DEFAULT_STUDENT, DEFAULT_TEACHER)).toBe(false);
    expect(
      canAdvanceFrom('about', 'teacher', DEFAULT_STUDENT, {
        ...DEFAULT_TEACHER,
        displayName: 'Anna',
      })
    ).toBe(true);
  });

  it('requires a studio name on the teacher studio step', () => {
    expect(canAdvanceFrom('studio', 'teacher', DEFAULT_STUDENT, DEFAULT_TEACHER)).toBe(false);
    expect(
      canAdvanceFrom('studio', 'teacher', DEFAULT_STUDENT, {
        ...DEFAULT_TEACHER,
        studioName: 'Warsaw Guitar',
      })
    ).toBe(true);
  });

  it('starts a teacher in the Warsaw timezone', () => {
    expect(DEFAULT_TEACHER.timezone).toBe('Europe/Warsaw');
    expect(TIMEZONE_OPTIONS[0]).toBe('Europe/Warsaw');
  });

  it('walks a teacher through four steps, without a "first lesson" step', () => {
    expect(TEACHER_STEPS.map((step) => step.key)).toEqual(['role', 'about', 'studio', 'done']);
  });
});

describe('estimateMinutesLeft', () => {
  it('counts the steps still ahead, never below one minute', () => {
    expect(estimateMinutesLeft(3, 1)).toBe(1);
    expect(estimateMinutesLeft(4, 1)).toBe(2);
    expect(estimateMinutesLeft(4, 2)).toBe(1);
    expect(estimateMinutesLeft(3, 2)).toBe(1);
  });
});

describe('wizardProgress', () => {
  it('shows an invited student the finished password step first', () => {
    const journey = wizardProgress(['journey', 'done'], 0, 'student');
    expect(journey).toEqual({ keys: ['password', 'journey', 'done'], current: 1, total: 3 });

    const done = wizardProgress(['journey', 'done'], 1, 'student');
    expect(done.current).toBe(2);
    expect(done.total).toBe(3);
  });

  it('leaves the path alone when the role is chosen in the wizard', () => {
    const progress = wizardProgress(['role', 'about', 'studio', 'schedule', 'done'], 1);
    expect(progress.keys).toEqual(['role', 'about', 'studio', 'schedule', 'done']);
    expect(progress.current).toBe(1);
    expect(progress.total).toBe(5);
  });
});

describe('saveErrorKey', () => {
  it.each([
    ['Onboarding is already complete for this account', 'alreadyComplete'],
    ['Unauthorized', 'unauthorized'],
    ['Forbidden', 'unauthorized'],
    ['This action is not available on test accounts', 'testAccount'],
    ['Invalid onboarding data', 'invalid'],
    ['Failed to update profile', 'failed'],
    ['An unexpected error occurred', 'failed'],
    ['something the action never said before', 'failed'],
  ])('maps "%s" to %s', (error, key) => {
    expect(saveErrorKey(error)).toBe(key);
  });
});
