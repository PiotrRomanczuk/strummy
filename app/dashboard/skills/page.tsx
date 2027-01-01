import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { getChordsDueCount } from '@/app/actions/chord-srs';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { QuizHome } from '@/components/skills/QuizHome';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getChordQuizStats } from '@/lib/services/chord-quiz-stats-queries';
import { cn } from '@/lib/utils';

/**
 * Chord quiz home (design v2, 2a/2b): recent accuracy, today's goal, the quiz
 * modes and the chords missed most. Same view for student, teacher and admin.
 *
 * Not to be confused with the skill-assessment checklist (doc 11); this route
 * owns practice tools only. See the SKL-2 note in `menu.constants.ts`.
 */
export default async function Page() {
  const { user, profileId } = await getUserWithRolesSSR();
  if (!user || !profileId) redirect('/sign-in?redirect=/dashboard/skills');

  const [due, stats] = await Promise.all([
    getChordsDueCount(),
    getChordQuizStats(profileId, new Date()),
  ]);

  return (
    <div className={cn(themeFontClass, 'min-h-full')}>
      <QuizHome stats={stats} dueCount={'count' in due ? due.count : 0} />
    </div>
  );
}
