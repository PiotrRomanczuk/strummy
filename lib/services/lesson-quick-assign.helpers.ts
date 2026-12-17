import { getLocale, getTranslations } from 'next-intl/server';

import { isAppLocale } from '@/i18n/locales';
import type { createClient } from '@/lib/supabase/server';

type SessionClient = Awaited<ReturnType<typeof createClient>>;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Homework from a lesson is due at the student's next scheduled lesson, else in a week. */
export async function nextLessonDueDate(supabase: SessionClient, studentId: string): Promise<string> {
  const { data } = await supabase
    .from('lessons')
    .select('scheduled_at')
    .eq('student_id', studentId)
    .eq('status', 'SCHEDULED')
    .is('deleted_at', null)
    .gt('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.scheduled_at ?? new Date(Date.now() + WEEK_MS).toISOString();
}

/**
 * The homework title in the student's language. A student who has signed in
 * chose it when setting their password; an unclaimed profile carries only the
 * column default, so the teacher's language is the better guess there.
 */
export async function homeworkTitle(
  supabase: SessionClient,
  studentId: string,
  songTitle: string
): Promise<string> {
  const { data } = await supabase
    .from('profiles')
    .select('locale, user_id')
    .eq('id', studentId)
    .maybeSingle();
  const studentLocale = data?.user_id ? data.locale : null;
  const locale = isAppLocale(studentLocale) ? studentLocale : await getLocale();
  const t = await getTranslations({ locale, namespace: 'Lessons' });
  return t('quickAssignHomeworkTitle', { song: songTitle });
}
