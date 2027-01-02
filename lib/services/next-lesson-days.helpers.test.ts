import { nextLessonDays } from './next-lesson-days.helpers';

const lesson = (id: string, student_id: string, scheduled_at: string) => ({
  id,
  student_id,
  scheduled_at,
});
const lessons = [
  lesson('l1', 'emma', '2027-01-04T16:00:00Z'),
  lesson('l2', 'liam', '2027-01-05T16:00:00Z'),
  lesson('l3', 'emma', '2027-01-11T16:00:00Z'),
];

it("takes each student's first lesson", () => {
  expect(nextLessonDays(lessons)).toEqual({ emma: '2027-01-04', liam: '2027-01-05' });
});

it('from a lesson still ahead, takes the one after it for its student only', () => {
  expect(nextLessonDays(lessons, 'l1')).toEqual({ emma: '2027-01-11', liam: '2027-01-05' });
});

it('gives no day when the opened lesson is the last one', () => {
  expect(nextLessonDays(lessons, 'l3')).toEqual({ liam: '2027-01-05' });
});

it('ignores an opened lesson that is already over', () => {
  expect(nextLessonDays(lessons, 'gone')).toEqual(nextLessonDays(lessons));
});

it.each([
  ['winter', '2027-01-04T23:30:00Z', '2027-01-05'],
  ['summer', '2027-07-04T22:30:00Z', '2027-07-05'],
])('names the day in Poland, not in UTC (%s)', (_season, at, day) => {
  expect(nextLessonDays([lesson('l1', 'emma', at)])).toEqual({ emma: day });
});
