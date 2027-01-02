/**
 * What the lessons list says about a lesson: its status in words and colour, the
 * colour of a song's stage, and the count per status of a list.
 * An unclosed past lesson is "overdue" to staff, neutral to the student.
 *
 * @see lib/services/lessons-queries.ts
 */
import enMessages from '@/messages/en.json';
import {
  lessonStatusColour,
  lessonStatusLabel,
  songStatusColour,
  summariseLessons,
  type LessonRow,
} from './lessons-queries';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));

const t = (key: string) => enMessages.Lessons[key as keyof typeof enMessages.Lessons];
const past = new Date(Date.now() - 60_000).toISOString();
const future = new Date(Date.now() + 60_000).toISOString();

describe('lessonStatusLabel', () => {
  it.each([
    ['SCHEDULED', 'Scheduled'],
    ['IN_PROGRESS', 'In progress'],
    ['COMPLETED', 'Completed'],
    ['CANCELLED', 'Cancelled'],
  ])('reads %s, in either case, as "%s"', (status, label) => {
    expect(lessonStatusLabel(status, t)).toBe(label);
    expect(lessonStatusLabel(status.toLowerCase(), t)).toBe(label);
  });

  it('shows a status it does not know as it is', () => {
    expect(lessonStatusLabel('MYSTERY', t)).toBe('MYSTERY');
  });

  it('calls a past lesson nobody closed overdue, to staff', () => {
    expect(lessonStatusLabel('SCHEDULED', t, past)).toBe('Overdue');
    expect(lessonStatusLabel('scheduled', t, past)).toBe('Overdue');
  });

  it('tells the student it awaits confirmation', () => {
    expect(lessonStatusLabel('SCHEDULED', t, past, true)).toBe('Awaiting confirmation');
  });

  it.each([
    ['staff', false],
    ['the student', true],
  ])('leaves an upcoming lesson and a closed one as they are, to %s', (_who, isStudent) => {
    expect(lessonStatusLabel('SCHEDULED', t, future, isStudent)).toBe('Scheduled');
    expect(lessonStatusLabel('COMPLETED', t, past, isStudent)).toBe('Completed');
  });

  it('takes the word for overdue from the translations, with no English of its own', () => {
    expect(lessonStatusLabel('scheduled', (key) => key, past)).toBe('statusOverdue');
  });
});

describe('lessonStatusColour', () => {
  it('has one colour for a status in either case', () => {
    expect(lessonStatusColour('COMPLETED')).toBe('var(--success)');
    expect(lessonStatusColour('cancelled')).toBe('var(--ink-4)');
  });

  it('gives a status it does not know the muted colour', () => {
    expect(lessonStatusColour('MYSTERY')).toBe('var(--ink-4)');
  });

  it('warns staff about a past lesson nobody closed', () => {
    expect(lessonStatusColour('SCHEDULED', past)).toBe('var(--warn)');
    expect(lessonStatusColour('scheduled', past)).toBe('var(--warn)');
  });

  it('stays muted for the student', () => {
    expect(lessonStatusColour('SCHEDULED', past, true)).toBe('var(--ink-4)');
  });

  it('does not warn about an upcoming lesson, a closed one, or one without a date', () => {
    expect(lessonStatusColour('SCHEDULED', future)).toBe('var(--info)');
    expect(lessonStatusColour('COMPLETED', past)).toBe('var(--success)');
    expect(lessonStatusColour('SCHEDULED')).toBe('var(--info)');
  });
});

// No screen uses this yet.
describe('songStatusColour', () => {
  it('tells the five stages of a song apart', () => {
    const stages = ['to_learn', 'started', 'remembered', 'with_author', 'mastered'];
    expect(new Set(stages.map(songStatusColour)).size).toBe(stages.length);
  });

  it('gives a stage it does not know the colour of a song not started', () => {
    expect(songStatusColour('???')).toBe(songStatusColour('to_learn'));
  });
});

// No screen uses this yet: the list takes its counts from getLessonsBreakdown.
describe('summariseLessons', () => {
  const withStatus = (status: string) => ({ status }) as LessonRow;

  it('is empty for an empty list', () => {
    expect(summariseLessons([])).toEqual({ total: 0, byStatus: {} });
  });

  it('counts a status together in either case', () => {
    expect(summariseLessons(['SCHEDULED', 'scheduled', 'COMPLETED'].map(withStatus))).toEqual({
      total: 3,
      byStatus: { scheduled: 2, completed: 1 },
    });
  });
});
