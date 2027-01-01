import {
  knownToStudent,
  lessonChange,
  type LessonState,
  type WithdrawnMail,
} from './lesson-change';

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
  [
    'planned again for the same time: it takes place after all',
    cancelled(),
    planned(),
    { ...moved(MONDAY, MONDAY), templateData: { oldAt: MONDAY, newAt: MONDAY, isRestored: true } },
  ],
])('%s', (_what, known, current, expected) => {
  expect(lessonChange(known, current, NOW)).toEqual(expected);
});

it.each([
  ['a past lesson is recorded as not held', planned(PAST), cancelled(PAST)],
  ['a lesson is moved to a time already past', planned(), planned(PAST)],
  ['a cancelled lesson is moved', cancelled(), cancelled(TUESDAY)],
  ['a past cancelled lesson is planned again', cancelled(PAST), planned(PAST)],
  [
    'a lesson that took place gets another date',
    planned(),
    { ...planned(TUESDAY), status: 'COMPLETED' },
  ],
  ['the same time is written another way', planned(), planned('2035-06-04T17:00:00+02:00')],
])('tells nothing when %s', (_what, known, current) => {
  expect(lessonChange(known, current, NOW)).toBeNull();
});

describe('what the student was last told', () => {
  const SECOND = 1000;
  const claimed = (secondsAgo: number) => new Date(NOW - secondsAgo * SECOND).toISOString();
  const mail = (over: Partial<WithdrawnMail> = {}): WithdrawnMail => ({
    notification_type: 'lesson_rescheduled',
    created_at: '2035-06-01T11:00:00Z',
    claimed_at: null,
    template_data: { oldAt: MONDAY, newAt: TUESDAY, known: planned() },
    ...over,
  });
  const cancellation = { lessonAt: MONDAY, known: planned() };

  it.each([
    ['no mail waits: the lesson before the save', [], planned(PAST)],
    ['a waiting mail has told them nothing', [mail()], planned()],
    [
      'a mail being sent has told them the new time',
      [mail({ claimed_at: claimed(5) })],
      planned(TUESDAY),
    ],
    [
      'a mail being sent has told them it is cancelled',
      [
        mail({
          notification_type: 'lesson_cancelled',
          claimed_at: claimed(5),
          template_data: cancellation,
        }),
      ],
      cancelled(),
    ],
    ['the claim of a drain that died is void', [mail({ claimed_at: claimed(601) })], planned()],
    [
      'the oldest waiting mail remembers, whatever the order',
      [
        mail({ created_at: '2035-06-01T11:30:00Z', template_data: { known: planned(TUESDAY) } }),
        mail(),
      ],
      planned(),
    ],
    [
      'a mail without exact times',
      [mail({ claimed_at: claimed(5), template_data: null })],
      planned(PAST),
    ],
  ])('%s', (_what, withdrawn, expected) => {
    expect(knownToStudent(withdrawn, planned(PAST), NOW)).toEqual(expected);
  });
});
