import type { SkillLevel, StudentJourneyData, TeacherStudioData } from '@/types/onboarding';

/** One step of a wizard path. Titles and subtitles live in `messages/*` (`Onboarding.steps.<key>`). */
export interface WizardStep {
  key: string;
}

/** Student path: role → one combined "guitar journey" screen → done. */
export const STUDENT_STEPS: WizardStep[] = [{ key: 'role' }, { key: 'journey' }, { key: 'done' }];

/**
 * Teacher path (design v2 2a–2d): role → about you → studio → done. There is
 * no "first lesson" step: it led to pages an account awaiting approval cannot
 * open, and its fields were never saved.
 */
export const TEACHER_STEPS: WizardStep[] = [
  { key: 'role' },
  { key: 'about' },
  { key: 'studio' },
  { key: 'done' },
];

export interface LevelOption {
  key: SkillLevel;
  title: string;
  sub: string;
}

export const LEVEL_OPTIONS: LevelOption[] = [
  { key: 'beginner', title: 'New to guitar', sub: 'Open chords coming together' },
  { key: 'novice', title: 'A few months in', sub: 'C–G–D feel natural' },
  { key: 'intermediate', title: 'Confident', sub: 'Songs from memory · barre chords' },
  { key: 'advanced', title: 'Many years in', sub: 'Improvising · complex pieces' },
];

export const GOAL_OPTIONS: { key: string; label: string }[] = [
  { key: 'classics', label: 'Learn classic songs' },
  { key: 'fingerstyle', label: 'Fingerstyle / classical' },
  { key: 'songwriting', label: 'Write my own songs' },
  { key: 'theory', label: 'Understand theory' },
  { key: 'perform', label: 'Play live / open mic' },
  { key: 'jam', label: 'Jam with friends' },
  { key: 'record', label: 'Record my playing' },
  { key: 'speed', label: 'Get faster / cleaner' },
];

/**
 * What the player actually has to hand. Asked of both roles and written to
 * `user_preferences.instrument_preference`.
 *
 * `none` is a first-class answer, not an omission: a brand-new student who has
 * not bought a guitar yet is exactly the person a teacher most needs to know
 * about before lesson one, and offering the option beats leaving them to skip
 * the question or pick something untrue.
 */
export const GUITAR_OPTIONS: { key: string; label: string }[] = [
  { key: 'acoustic', label: 'Acoustic (steel-string)' },
  { key: 'classical', label: 'Classical (nylon)' },
  { key: 'electric', label: 'Electric' },
  { key: 'bass', label: 'Bass' },
  { key: 'ukulele', label: 'Ukulele' },
  { key: 'none', label: "I don't have one yet" },
];

/** Labels for keys stored in `instrument_preference`, for read-only surfaces. */
export const GUITAR_LABELS: Record<string, string> = Object.fromEntries(
  GUITAR_OPTIONS.map((o) => [o.key, o.label])
);

/** Goal key → prose, for surfaces that show what a student told onboarding. */
export const GOAL_LABELS: Record<string, string> = Object.fromEntries(
  GOAL_OPTIONS.map((g) => [g.key, g.label])
);

export const PRACTICE_TARGETS = [10, 15, 20, 30, 45, 60];
export const LESSON_LENGTHS = [30, 45, 60, 90];
/** Styles a teacher takes students for; labels in `Onboarding.teaches.<key>`. */
export const TEACHES_OPTIONS = [
  'acoustic',
  'electric',
  'classical',
  'bass',
  'ukulele',
  'theory',
  'songwriting',
];

export const DEFAULT_TIMEZONE = 'Europe/Warsaw';

/**
 * IANA zones offered in the studio step, home zone first. Labels live in
 * `Onboarding.timezones.<id with "/" as "_">`.
 */
export const TIMEZONE_OPTIONS = [
  'Europe/Warsaw',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Prague',
  'Europe/Vilnius',
  'Europe/Kyiv',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
  'UTC',
];

/** Message key of a zone label: next-intl keys cannot be looked up through a "/" path. */
export const timezoneKey = (zone: string): string => zone.replace('/', '_');

export const DEFAULT_STUDENT: StudentJourneyData = {
  skillLevel: 'beginner',
  goals: [],
  dailyGoalMinutes: 20,
  guitars: [],
};

export const DEFAULT_TEACHER: TeacherStudioData = {
  displayName: '',
  instrument: '',
  yearsExperience: '',
  studioName: '',
  tagline: '',
  city: '',
  timezone: DEFAULT_TIMEZONE,
  teaches: ['acoustic'],
  defaultLessonMinutes: 45,
  guitars: [],
};
