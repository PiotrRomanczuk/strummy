import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import {
  getStudentPreferences,
  getStudentProfile,
  getStudentRepertoire,
} from './student-detail-queries';
import {
  getStudentLatestNote,
  getStudentPracticeHistory,
  getStudentUpcomingLessons,
  type LatestNote,
  type UpcomingLesson,
} from './parent-health-queries';
import {
  currentStreak,
  DEFAULT_DAILY_GOAL_MINUTES,
  summarisePracticeWeek,
  type PracticeDay,
  type PracticeWeek,
} from './parent-health.helpers';
import {
  getChildAssignments,
  getChildPastLessons,
  type ParentAssignment,
  type ParentPastLesson,
} from './parent-child-activity-queries';
import { withChildTeacherNames } from './parent-teacher-names-queries';

export type ParentChild = {
  id: string;
  name: string;
  email: string | null;
};

export type ParentChildOverview = {
  id: string;
  name: string;
  skillLevel: string | null;
  teacherName: string | null;
  streakDays: number;
  songCount: number;
  practiceWeek: PracticeWeek;
  practiceDays: PracticeDay[];
  upcomingLessons: UpcomingLesson[];
  latestNote: LatestNote | null;
  /** Open homework first, then the most recently finished. */
  assignments: ParentAssignment[];
  /** Lessons that already happened, newest first. */
  pastLessons: ParentPastLesson[];
  /** The child's repertoire: what they are learning and how far they got. */
  songs: Array<{ id: string; title: string; author: string | null; status: string }>;
};

/** Name, then e-mail, then a fixed word; blank text counts as missing. */
const childName = (fullName: string | null, email: string | null): string =>
  fullName?.trim() || email?.trim() || 'Your child';

const capitalise = (value: string): string =>
  value.length === 0 ? value : value[0].toUpperCase() + value.slice(1);

/**
 * Children linked to a parent via profiles.parent_id. RLS
 * (profiles_select_parent) already restricts this to the caller's own
 * children, so no extra guard is needed here.
 */
export async function getParentChildren(parentId: string): Promise<ParentChild[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('parent_id', parentId)
    .order('full_name', { ascending: true });

  if (error) {
    logger.warn('[parent-dashboard] children error', { error: error.message });
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    name: childName(row.full_name as string | null, row.email as string | null),
    email: (row.email as string) ?? null,
  }));
}

/**
 * Choose which child to show: the requested one when it is actually linked,
 * otherwise the first linked child, otherwise null. Pure — safe to unit-test.
 */
export function resolveActiveChildId(
  children: ParentChild[],
  requestedId: string | undefined
): string | null {
  if (children.length === 0) return null;
  if (requestedId && children.some((child) => child.id === requestedId)) return requestedId;
  return children[0].id;
}

/**
 * Compose one child's check-in view from the existing student-detail and
 * student-health queries. Returns null when the child is not readable (not
 * linked / removed) so the caller can fall back to the empty state.
 */
export async function getParentChildOverview(
  childId: string,
  now: Date = new Date()
): Promise<ParentChildOverview | null> {
  const profile = await getStudentProfile(childId);
  if (!profile) return null;

  const [preferences, practiceDays, upcoming, latest, repertoire, assignments, pastLessons] =
    await Promise.all([
      getStudentPreferences(childId),
      getStudentPracticeHistory(childId, now),
      getStudentUpcomingLessons(childId),
      getStudentLatestNote(childId, now),
      getStudentRepertoire(childId),
      getChildAssignments(childId, now),
      getChildPastLessons(childId, now),
    ]);
  const { lessons, note } = await withChildTeacherNames(childId, upcoming, latest);

  return {
    id: profile.id,
    name: childName(profile.fullName, profile.email),
    skillLevel: preferences?.skillLevel ? capitalise(preferences.skillLevel) : null,
    teacherName: note?.teacherName ?? lessons[0]?.teacherName ?? null,
    streakDays: currentStreak(practiceDays),
    songCount: repertoire.length,
    practiceWeek: summarisePracticeWeek(practiceDays, DEFAULT_DAILY_GOAL_MINUTES),
    practiceDays,
    upcomingLessons: lessons,
    latestNote: note,
    assignments,
    pastLessons,
    songs: repertoire.map((row) => ({
      id: row.id,
      title: row.songTitle,
      author: row.songAuthor,
      status: row.status,
    })),
  };
}
