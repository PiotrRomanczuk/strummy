import { StudentActivityCard } from './StudentDashboard.Activity';
import { StudentCountdown } from './StudentDashboard.Countdown';
import { StudentGreeting } from './StudentDashboard.Greeting';
import { StudentLastLessonCard } from './StudentDashboard.LastLesson';
import { StudentMobileTop } from './StudentDashboard.Mobile';
import { DashboardMobileHeader } from '../DashboardMobileHeader';
import { StudentPracticeSet } from './StudentDashboard.PracticeSet';
import { StudentAchievementsCard, StudentStreakCard } from './StudentDashboard.Progress';
import { StudentRepertoireCard } from './StudentDashboard.Repertoire';
import { StudentSongOfWeekCard } from './StudentDashboard.SongOfWeek';
import type { StudentHomeData } from './student-home.data';
import { BillingHomeCard } from '@/components/billing/BillingHomeCard';
import type { BillingSummary } from '@/lib/services/billing/family-billing.helpers';

type Props = {
  home: StudentHomeData;
  now: Date;
  fullName: string | null;
  email: string;
  /** Null when the teacher does not use billing — the card is then not shown. */
  billing?: BillingSummary | null;
};

/**
 * Design v2 student dashboard — "what do I practice today?". Desktop: the left
 * column stacks the next-lesson card, today's practice, the last-lesson recap
 * and the repertoire; the right column holds billing, streak, activity,
 * achievements and the song of the week. Phones get the compact mobile top
 * (countdown, set list, stat strip, recap) instead of the left-column cards.
 */
export const StudentDashboard = ({ home, now, fullName, email, billing = null }: Props) => (
  <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
    <StudentGreeting fullName={fullName} email={email} now={now} />
    <DashboardMobileHeader fullName={fullName} email={email} now={now} />
    <div className="md:hidden">
      <StudentMobileTop home={home} now={now} />
    </div>

    <div className="ui-student-secondary">
      <div className="ui-student-col">
        <div className="hidden flex-col gap-3 md:flex">
          <StudentCountdown lesson={home.nextLesson} week={home.week} now={now} />
          <StudentPracticeSet
            items={home.practiceSet}
            minutesToday={home.minutesToday}
            lesson={home.nextLesson}
          />
          <StudentLastLessonCard lesson={home.lastLesson} homework={home.homework} />
        </div>
        <StudentRepertoireCard songs={home.repertoire} agoBySong={home.agoBySong} />
      </div>
      <div className="ui-student-col">
        {billing && <BillingHomeCard summary={billing} href="/dashboard/billing" />}
        <div className="hidden md:block">
          <StudentStreakCard streak={home.streak} />
        </div>
        <StudentActivityCard items={home.activity} now={now} />
        <StudentAchievementsCard {...home.achievements} />
        <StudentSongOfWeekCard />
      </div>
    </div>
  </div>
);
