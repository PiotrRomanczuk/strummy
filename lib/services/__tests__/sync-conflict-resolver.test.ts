/**
 * Comparing a lesson with its calendar event, and who wins. The functions that
 * read and write conflicts run on the real database:
 * app/actions/calendar-conflicts.rls.test.ts.
 *
 * @see lib/services/sync-conflict-resolver.ts
 */
import {
  detectConflict,
  resolveConflict,
  DEFAULT_CONFLICT_CONFIG,
  type GoogleEventData,
  type LessonData,
} from '../sync-conflict-resolver';

describe('detectConflict', () => {
  const LESSON: LessonData = {
    id: 'lesson-123',
    title: 'Guitar Lesson',
    scheduled_at: '2026-02-10T15:00:00Z',
    notes: 'Practice scales',
    updated_at: '2026-02-10T14:00:00Z',
    google_event_id: 'event-123',
  };
  const EVENT: GoogleEventData = {
    id: 'event-123',
    summary: 'Guitar Lesson',
    description: 'Practice scales',
    start: { dateTime: '2026-02-10T15:00:00Z' },
    updated: '2026-02-10T14:02:00Z',
  };
  const TITLE = { title: { local: 'Guitar Lesson', remote: 'Piano Lesson' } };
  const TIME = { scheduled_at: { local: '2026-02-10T15:00:00Z', remote: '2026-02-10T16:00:00Z' } };
  const NOTES = { notes: { local: 'Practice scales', remote: 'Practice chords' } };

  it('sees none when only the time of the last change differs', () => {
    expect(detectConflict(LESSON, EVENT)).toBeNull();
  });

  it('sees none between a lesson without notes and an event without a description', () => {
    const { description: _none, ...bare } = EVENT;
    expect(detectConflict({ ...LESSON, notes: null }, bare)).toBeNull();
  });

  it.each<[string, Partial<GoogleEventData>, object]>([
    ['the title', { summary: 'Piano Lesson' }, TITLE],
    ['the hour', { start: { dateTime: '2026-02-10T16:00:00Z' } }, TIME],
    ['the notes', { description: 'Practice chords' }, NOTES],
    [
      'all three',
      {
        summary: 'Piano Lesson',
        start: { dateTime: '2026-02-10T16:00:00Z' },
        description: 'Practice chords',
      },
      { ...TITLE, ...TIME, ...NOTES },
    ],
    [
      'notes that the event no longer has',
      { description: undefined },
      { notes: { local: 'Practice scales', remote: null } },
    ],
  ])('names %s as what differs, and how far apart the changes were', (_what, change, fields) => {
    expect(detectConflict(LESSON, { ...EVENT, ...change })).toEqual({
      lessonId: 'lesson-123',
      lessonUpdated: new Date('2026-02-10T14:00:00Z'),
      eventUpdated: new Date('2026-02-10T14:02:00Z'),
      timeDifferenceMs: 120_000,
      fields,
    });
  });

  it('gives the time between the changes as positive, also when the lesson was changed last', () => {
    const later = { ...LESSON, title: 'Piano Lesson', updated_at: '2026-02-10T14:04:00Z' };
    const conflict = detectConflict(later, EVENT);
    expect(conflict?.timeDifferenceMs).toBe(120_000);
    expect(conflict && resolveConflict(conflict)).toBe('use_local');
  });
});

describe('resolveConflict', () => {
  const changed = (lesson: string, event: string) => ({
    lessonId: 'lesson-123',
    lessonUpdated: new Date(lesson),
    eventUpdated: new Date(event),
    timeDifferenceMs: Math.abs(Date.parse(lesson) - Date.parse(event)),
    fields: { title: { local: 'Title A', remote: 'Title B' } },
  });
  const AT_TWO = '2026-02-10T14:00:00Z';
  const HALF_A_MINUTE_LATER = '2026-02-10T14:00:30Z';
  const A_MINUTE_LATER = '2026-02-10T14:01:00Z';

  it('takes the event when it was changed last', () => {
    expect(resolveConflict(changed(AT_TWO, '2026-02-10T14:30:00Z'))).toBe('use_remote');
  });

  it('takes the lesson when it was changed last', () => {
    expect(resolveConflict(changed('2026-02-10T14:30:00Z', AT_TWO))).toBe('use_local');
  });

  it('leaves changes less than a minute apart to the teacher', () => {
    expect(resolveConflict(changed(AT_TWO, HALF_A_MINUTE_LATER))).toBe('manual_review');
    expect(resolveConflict(changed(AT_TWO, A_MINUTE_LATER))).toBe('use_remote');
  });

  it('takes the later of two close changes when manual review is off', () => {
    const noReview = { ...DEFAULT_CONFLICT_CONFIG, enableManualReview: false };
    expect(resolveConflict(changed(AT_TWO, HALF_A_MINUTE_LATER), noReview)).toBe('use_remote');
    expect(resolveConflict(changed(HALF_A_MINUTE_LATER, AT_TWO), noReview)).toBe('use_local');
  });
});
