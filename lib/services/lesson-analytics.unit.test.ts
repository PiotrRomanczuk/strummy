import { summariseLessonAnalytics } from './lesson-analytics';
import { fetchAnalyticsLessons, type AnalyticsLesson } from './lesson-analytics-query';

const lesson = (over: Partial<Record<keyof AnalyticsLesson, unknown>> = {}) =>
  ({
    id: 'l1',
    status: 'COMPLETED',
    scheduled_at: '2026-01-05T16:30:00Z',
    duration_minutes: 45,
    teacher_id: 't1',
    teacher: { email: 't@example.test', full_name: 'Teacher' },
    lesson_songs: [],
    ...over,
  }) as AnalyticsLesson;

/** A query builder that answers each page request with the next of `pages`. */
function clientWith(pages: { data: unknown; error: unknown }[]) {
  const range = jest.fn(async () => pages.shift());
  const builder: Record<string, unknown> = { range };
  for (const name of ['from', 'select', 'is', 'eq', 'gte', 'lt', 'order']) {
    builder[name] = () => builder;
  }
  return { client: builder as never, range };
}

describe('lesson analytics', () => {
  it('counts lessons (completed: not planned or under way), songs, teachers, studio hours', () => {
    const result = summariseLessonAnalytics([
      lesson({
        lesson_songs: [
          { status: 'mastered', songs: { level: 'beginner' } },
          { status: 'started', songs: null },
        ],
      }),
      lesson({ id: 'l2', status: 'CANCELLED', duration_minutes: null, teacher: null }),
      lesson({ id: 'l3', status: 'SCHEDULED' }),
      lesson({ id: 'l4', status: 'IN_PROGRESS' }),
    ]);

    expect(result.overview).toEqual({
      totalLessons: 4,
      completedLessons: 1,
      cancelledLessons: 1,
      completionRate: 25,
      averageDuration: 45,
    });
    expect(result.progress).toEqual({
      songsStarted: 1,
      songsMastered: 1,
      averageProgress: 50,
      levelDistribution: { beginner: 1, unknown: 1 },
    });
    expect(result.teacherPerformance.t1).toMatchObject({
      totalLessons: 4,
      completedLessons: 1,
      completionRate: 25,
      teacher: { email: 't@example.test', fullName: 'Teacher' },
    });
    expect(result.timeAnalytics.peakHours).toEqual({ '17': 4 });
    expect(result.timeAnalytics.weeklyDistribution).toEqual({ Monday: 4 });
  });

  it('reads past the first 1000 rows', async () => {
    const full = Array.from({ length: 1000 }, () => lesson());
    const { client, range } = clientWith([
      { data: full, error: null },
      { data: [lesson()], error: null },
    ]);

    const { rows } = await fetchAnalyticsLessons(client, {});

    expect(rows).toHaveLength(1001);
    expect(range).toHaveBeenLastCalledWith(1000, 1999);
  });

  it('keeps only the asked studio days', async () => {
    const { client } = clientWith([
      {
        data: [
          // 00:30 on the 5th in Warsaw, still the 4th in UTC.
          lesson({ id: 'in', scheduled_at: '2026-01-04T23:30:00Z' }),
          lesson({ id: 'before', scheduled_at: '2026-01-04T22:30:00Z' }),
          lesson({ id: 'after', scheduled_at: '2026-01-05T23:30:00Z' }),
        ],
        error: null,
      },
    ]);

    const scope = { dateFrom: '2026-01-05', dateTo: '2026-01-05' };
    const { rows } = await fetchAnalyticsLessons(client, scope);

    expect(rows?.map((row) => row.id)).toEqual(['in']);
  });

  it('passes a failed read on instead of reporting zero lessons', async () => {
    const error = { code: '42703' };
    const { client } = clientWith([{ data: null, error }]);

    expect(await fetchAnalyticsLessons(client, {})).toEqual({ rows: null, error });
  });
});
