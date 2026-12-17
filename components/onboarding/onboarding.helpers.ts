import type {
  OnboardingRole,
  SkillLevel,
  StudentJourneyData,
  TeacherStudioData,
} from '@/types/onboarding';

const SKILL_LEVELS: readonly string[] = ['beginner', 'novice', 'intermediate', 'advanced'];

/** profiles.skill_level is free text in the schema; only the wizard's four levels seed it. */
export const isSkillLevel = (value: unknown): value is SkillLevel =>
  typeof value === 'string' && SKILL_LEVELS.includes(value);

/** Initials for the studio avatar chip, from the studio (or owner) name. */
export const studioInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

/** Rough "time left" estimate for the rail footer (≈1 min per remaining step). */
export const estimateSecondsLeft = (total: number, current: number): number =>
  Math.max(1, (total - current) * 60);

/** "Time left" for the rail footer: ≈1 min per step still ahead, never below 1. */
export const estimateMinutesLeft = (total: number, current: number): number =>
  Math.max(1, total - current - 1);

export interface WizardProgress {
  /** Keys shown in the rail, in order (a locked student gets the finished password step first). */
  keys: string[];
  /** Zero-based position of the active step within `keys`. */
  current: number;
  total: number;
}

/**
 * What the rail and the "Krok n z m" counters show. An invited student already
 * set a password on the invite screen, so the rail starts with that step
 * marked done: they see the same three steps the invite promised, while the
 * wizard itself walks two.
 */
export const wizardProgress = (
  stepKeys: string[],
  step: number,
  lockedRole?: OnboardingRole
): WizardProgress => {
  const hasPasswordStep = lockedRole === 'student';
  const keys = hasPasswordStep ? ['password', ...stepKeys] : stepKeys;
  return { keys, current: step + (hasPasswordStep ? 1 : 0), total: keys.length };
};

export type SaveErrorKey =
  'alreadyComplete' | 'unauthorized' | 'testAccount' | 'invalid' | 'failed';

/**
 * saveOnboarding answers in English (it is a server action shared with other
 * callers); the student sees a Polish sentence picked by what the action said.
 * Anything unrecognised falls back to the generic "try again".
 */
export const saveErrorKey = (error: string): SaveErrorKey => {
  switch (error) {
    case 'Onboarding is already complete for this account':
      return 'alreadyComplete';
    case 'Unauthorized':
    case 'Forbidden':
      return 'unauthorized';
    case 'This action is not available on test accounts':
      return 'testAccount';
    case 'Invalid onboarding data':
      return 'invalid';
    default:
      return 'failed';
  }
};

/**
 * Whether the wizard may advance past the given step. Role must be chosen;
 * the student journey needs at least one goal; the teacher must name
 * themselves and their studio. Schedule is always skippable.
 */
export const canAdvanceFrom = (
  stepKey: string,
  role: OnboardingRole | null,
  student: StudentJourneyData,
  teacher: TeacherStudioData
): boolean => {
  switch (stepKey) {
    case 'role':
      return role !== null;
    case 'journey':
      return student.goals.length > 0;
    case 'about':
      return teacher.displayName.trim().length > 0;
    case 'studio':
      return teacher.studioName.trim().length > 0;
    default:
      return true;
  }
};
