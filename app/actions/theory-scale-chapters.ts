'use server';

import { chapterShowsScale } from '@/components/theory/reader/chapter-content.helpers';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createLogger } from '@/lib/logger';
import { SCALE_DEFINITIONS } from '@/lib/music-theory';
import { createClient } from '@/lib/supabase/server';

const log = createLogger('theory-scale-chapters');

export type TheoryChapterLink = {
  courseId: string;
  lessonId: string;
  title: string;
  courseTitle: string;
};

/** How many chapters the fretboard lists under a scale. */
const LIMIT = 5;

type Row = {
  id: string;
  title: string;
  content: string;
  course_id: string;
  course: { title: string; is_published: boolean; deleted_at: string | null } | null;
};

/**
 * Published theory chapters that put `scaleKey` on a board (a ```fretboard
 * block), among those the signed-in user may read: RLS gives a student only
 * the courses they were given, staff every course. Drafts are left out.
 */
export async function listTheoryChaptersForScale(scaleKey: string): Promise<TheoryChapterLink[]> {
  if (!Object.hasOwn(SCALE_DEFINITIONS, scaleKey)) return [];
  const { user } = await getUserWithRolesSSR();
  if (!user) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('theoretical_lessons')
    .select(
      'id, title, content, course_id, course:theoretical_courses(title, is_published, deleted_at)'
    )
    .eq('is_published', true)
    .is('deleted_at', null)
    .like('content', `%scale=${scaleKey}%`)
    .order('sort_order', { ascending: true })
    .limit(50);
  if (error) {
    log.warn('list failed', { error: error.message });
    return [];
  }
  return ((data ?? []) as unknown as Row[])
    .filter((row) => row.course?.is_published && !row.course.deleted_at)
    .filter((row) => chapterShowsScale(row.content, scaleKey))
    .slice(0, LIMIT)
    .map((row) => ({
      courseId: row.course_id,
      lessonId: row.id,
      title: row.title,
      courseTitle: row.course?.title ?? '',
    }));
}
