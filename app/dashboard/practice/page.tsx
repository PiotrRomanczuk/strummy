import { redirect } from 'next/navigation';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import { getPracticeSessions, getStudentRepertoireSongs } from '@/app/actions/practice';
import { Practice, PracticeLoadError } from '@/components/practice';
import type { RepertoireSongOption } from '@/components/practice';

/**
 * Practice page (spec 05, net-new). Lists the signed-in student's practice
 * sessions and lets them log a new one or undo a session logged today. The
 * header counts every session, not only the listed ones; a failed read shows a
 * load error with a retry, never "no sessions" (#2897). With the practice
 * features switched off the route leads to the dashboard (decision in #2892:
 * a switched-off feature leaves nothing behind).
 */
export default async function PracticePage() {
  const { user } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in');
  if (!SHOW_PRACTICE_FEATURES) redirect('/dashboard');

  const [history, songsResult] = await Promise.all([
    getPracticeSessions(),
    getStudentRepertoireSongs(),
  ]);
  const songs: RepertoireSongOption[] = 'songs' in songsResult ? songsResult.songs : [];

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      {'sessions' in history ? (
        <Practice sessions={history.sessions} totals={history.totals} songs={songs} isOwnPractice />
      ) : (
        <PracticeLoadError />
      )}
    </div>
  );
}
