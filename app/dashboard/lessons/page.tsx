import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { redirect } from 'next/navigation';

import { LessonsList } from '@/components/lessons/LessonsList';
import { UUIDPattern } from '@/schemas/CommonSchema';
import { yearOptions } from '@/components/lessons/lessons-list.helpers';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import {
  getLessonsBreakdown,
  getRecentLessons,
  LESSONS_PAGE_SIZE,
  type LessonsSortValue,
} from '@/lib/services/lessons-queries';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500'],
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz'],
  display: 'swap',
});

const STATUS_KEYS = new Set(['scheduled', 'in_progress', 'completed', 'cancelled']);

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const parseStatuses = (value: string | string[] | undefined): string[] => {
  if (!value) return [];
  const raw = Array.isArray(value) ? value.join(',') : value;
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => STATUS_KEYS.has(s));
};

const parsePage = (value: string | string[] | undefined): number => {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number.parseInt(raw ?? '1', 10);
  return Number.isInteger(page) && page > 0 ? page : 1;
};

const SORT_VALUES = new Set<LessonsSortValue>([
  'newest',
  'oldest',
  'title_asc',
  'title_desc',
  'status_asc',
  'status_desc',
]);

const pickString = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** Unrecognised sort values fall back to the default — never reach the query. */
const parseSort = (value: string | string[] | undefined): LessonsSortValue => {
  const raw = pickString(value)?.toLowerCase();
  return raw && SORT_VALUES.has(raw as LessonsSortValue) ? (raw as LessonsSortValue) : 'newest';
};

const parseYear = (value: string | string[] | undefined): number | undefined => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  const year = Number.parseInt(raw, 10);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return undefined;
  return year;
};

export default async function LessonsPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, profileId, isAdmin, isTeacher, isStudent } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/lessons');
  }

  const params = await searchParams;
  // The list had a slide-in panel at `?selected=<id>` until 2026-12-16; old
  // links open the lesson page it previewed.
  const selected = pickString(params.selected)?.trim();
  if (selected && UUIDPattern.safeParse(selected).success)
    redirect(`/dashboard/lessons/${selected}`);
  const activeStatuses = parseStatuses(params.status);
  const activeSort = parseSort(params.sort);
  const activeYear = parseYear(params.year);
  // A recognised `sort=` param flips the grouped timeline into a flat, fully
  // sorted table. An unrecognised one is ignored entirely rather than silently
  // flattening the list with the default order.
  const flat = SORT_VALUES.has((pickString(params.sort)?.toLowerCase() ?? '') as LessonsSortValue);
  const years = yearOptions(new Date());
  const activePage = parsePage(params.page);

  const viewer = { isAdmin, isTeacher, isStudent };
  // The breakdown is intentionally NOT status-filtered — the chips must keep
  // showing their own counts while one of them is active.
  // Scoped by PROFILE id: these filter lessons.teacher_id / .student_id, both
  // of which are profile-id columns. With `user.id` a post-S2 account saw an
  // empty lesson list.
  const [lessons, breakdown] = await Promise.all([
    getRecentLessons(profileId, viewer, {
      statuses: activeStatuses.length > 0 ? activeStatuses : undefined,
      sort: activeSort,
      year: activeYear,
      page: activePage,
    }),
    getLessonsBreakdown(profileId, viewer, { year: activeYear }),
  ]);

  // Total for the ACTIVE filter, so the pager knows how many pages exist.
  const matchingTotal =
    activeStatuses.length > 0
      ? activeStatuses.reduce((sum, s) => sum + (breakdown.byStatus[s] ?? 0), 0)
      : breakdown.total;
  const pageCount = Math.max(1, Math.ceil(matchingTotal / LESSONS_PAGE_SIZE));
  const canCreate = isTeacher || isAdmin;
  const showStudentColumn = isTeacher || isAdmin;
  // Admins view multiple teachers' lessons, and a student's list names their
  // teacher (Claude Design "Lesson List · Student"); a teacher sees only their own.
  const showTeacherColumn = isAdmin || !showStudentColumn;

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <LessonsList
        lessons={lessons}
        breakdown={breakdown}
        canCreate={canCreate}
        showStudentColumn={showStudentColumn}
        showTeacherColumn={showTeacherColumn}
        activeStatuses={activeStatuses}
        activeSort={activeSort}
        activeYear={activeYear}
        activePage={activePage}
        pageCount={pageCount}
        flat={flat}
        years={years}
      />
    </div>
  );
}
