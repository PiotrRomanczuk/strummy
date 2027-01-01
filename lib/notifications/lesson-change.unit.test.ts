import { lessonChange, type LessonState } from './lesson-change';

const NOW = Date.parse('2035-06-01T12:00:00Z');
const PAST = '2035-05-25T15:00:00Z';
const MONDAY = '2035-06-04T15:00:00+00:00';
const TUESDAY = '2035-06-05T15:00:00+00:00';
const planned = (scheduledAt = MONDAY): LessonState => ({ status: 'SCHEDULED', scheduledAt });
const cancelled = (scheduledAt = MONDAY): LessonState => ({ status: 'CANCELLED', scheduledAt });
const moved = (oldAt: string, newAt: string) => ({
  type: 'lesson_rescheduled',
  templateData: { oldAt, newAt },
});
const calledOff = (lessonAt: string) => ({ type: 'lesson_cancelled', templateData: { lessonAt } });

it.each([
  ['a planned lesson is cancelled', planned(), cancelled(), calledOff(MONDAY)],
  [
    'moved and cancelled at once: the time they know',
    planned(),
    cancelled(TUESDAY),
    calledOff(MONDAY),
  ],
  ['a planned lesson is moved', planned(), planned(TUESDAY), moved(MONDAY, TUESDAY)],
  ['a missed lesson is moved ahead', planned(PAST), planned(), moved(PAST, MONDAY)],
  ['planned again for another time', cancelled(), planned(TUESDAY), moved(MONDAY, TUESDAY)],
])('%s', (_what, known, current, expected) => {
  expect(lessonChange(known, current, NOW)).toEqual(expected);
});

it.each([
  ['a past lesson is recorded as not held', planned(PAST), cancelled(PAST)],
  ['a lesson is moved to a time already past', planned(), planned(PAST)],
  ['a cancelled lesson is moved', cancelled(), cancelled(TUESDAY)],
  [
    'a lesson that took place gets another date',
    planned(),
    { ...planned(TUESDAY), status: 'COMPLETED' },
  ],
  ['the same time is written another way', planned(), planned('2035-06-04T17:00:00+02:00')],
])('tells nothing when %s', (_what, known, current) => {
  expect(lessonChange(known, current, NOW)).toBeNull();
});
