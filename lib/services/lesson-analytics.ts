import type { AnalyticsLesson } from './lesson-analytics-query';

type Counts = Record<string, number>;

const STUDIO_CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Warsaw',
  weekday: 'long',
  hour: '2-digit',
  hourCycle: 'h23',
});

const round = (value: number): number => Math.round(value * 100) / 100;
const percent = (part: number, all: number): number => (all > 0 ? (part / all) * 100 : 0);
const count = (counts: Counts, key: string) => {
  counts[key] = (counts[key] ?? 0) + 1;
};
const completed = (lessons: AnalyticsLesson[]) =>
  lessons.filter((l) => l.status === 'COMPLETED').length;

function overview(lessons: AnalyticsLesson[]) {
  const minutes = lessons.flatMap((l) => l.duration_minutes ?? []);
  const total = minutes.reduce((sum, m) => sum + m, 0);
  return {
    totalLessons: lessons.length,
    completedLessons: completed(lessons),
    cancelledLessons: lessons.filter((l) => l.status === 'CANCELLED').length,
    completionRate: round(percent(completed(lessons), lessons.length)),
    averageDuration: round(minutes.length > 0 ? total / minutes.length : 0),
  };
}

function progress(lessons: AnalyticsLesson[]) {
  const songs = lessons.flatMap((l) => l.lesson_songs);
  const statuses: Counts = {};
  const levelDistribution: Counts = {};
  for (const row of songs) {
    count(statuses, row.status);
    count(levelDistribution, row.songs?.level ?? 'unknown');
  }
  return {
    songsStarted: statuses.started ?? 0,
    songsMastered: statuses.mastered ?? 0,
    averageProgress: percent(statuses.mastered ?? 0, songs.length),
    levelDistribution,
  };
}

function teacherPerformance(lessons: AnalyticsLesson[]) {
  const byTeacher = Object.groupBy(lessons, (l) => l.teacher_id);
  return Object.fromEntries(
    Object.entries(byTeacher).map(([teacherId, own = []]) => [
      teacherId,
      {
        totalLessons: own.length,
        completedLessons: completed(own),
        completionRate: percent(completed(own), own.length),
        teacher: {
          email: own[0]?.teacher?.email ?? null,
          fullName: own[0]?.teacher?.full_name ?? null,
        },
      },
    ])
  );
}

/** Lessons by hour of day and weekday, both on the studio's clock. */
function timeAnalytics(lessons: AnalyticsLesson[]) {
  const peakHours: Counts = {};
  const weeklyDistribution: Counts = {};
  for (const lesson of lessons) {
    const parts = STUDIO_CLOCK.formatToParts(new Date(lesson.scheduled_at));
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    count(peakHours, part('hour'));
    count(weeklyDistribution, part('weekday'));
  }
  return { peakHours, weeklyDistribution, monthlyTrends: {} as Counts };
}

export const summariseLessonAnalytics = (lessons: AnalyticsLesson[]) => ({
  overview: overview(lessons),
  progress: progress(lessons),
  teacherPerformance: teacherPerformance(lessons),
  timeAnalytics: timeAnalytics(lessons),
});
