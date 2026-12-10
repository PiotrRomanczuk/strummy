import { redirect } from 'next/navigation';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { getPracticeSessions, getStudentRepertoireSongs } from '@/app/actions/practice';
import { Practice } from '@/components/practice';
import type { RepertoireSongOption } from '@/components/practice';

/**
 * Practice page (spec 05, net-new; design v2 3a/3b). Lists the signed-in
 * student's practice sessions and lets them log a new one or undo a session
 * logged today. The header counts every session, not only the listed ones; a
 * failed read shows a load error with a retry beside the log form, never "no
 * sessions" (#2897). With the practice features switched off the route leads to
 * the dashboard (decision in #2892: a switched-off feature leaves nothing behind).
 */
export default async function PracticePage() {
  const { user } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/practice');
  if (!SHOW_PRACTICE_FEATURES) redirect('/dashboard');

  const [history, songsResult] = await Promise.all([
    getPracticeSessions(),
    getStudentRepertoireSongs(),
  ]);
  const songs: RepertoireSongOption[] = 'songs' in songsResult ? songsResult.songs : [];
  const isLoaded = 'sessions' in history;

  return (
    <div className={themeFontClass}>
      <Practice
        sessions={isLoaded ? history.sessions : []}
        totals={isLoaded ? history.totals : { sessionCount: 0, totalMinutes: 0 }}
        songs={songs}
        isOwnPractice
        loadFailed={!isLoaded}
      />
    </div>
  );
}
