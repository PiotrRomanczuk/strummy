import { StudentActivityCard } from './StudentDashboard.Activity';
import { StudentCountdown } from './StudentDashboard.Countdown';
import { StudentGreeting } from './StudentDashboard.Greeting';
import { StudentLastLessonCard } from './StudentDashboard.LastLesson';
import { StudentKpiStrip } from './StudentDashboard.Kpi';
import { DashboardMobileHeader } from '../DashboardMobileHeader';
import { StudentPracticeSet } from './StudentDashboard.PracticeSet';
import { StudentProgressCard } from './StudentDashboard.Progress';
import { StudentRepertoireCard } from './repertoire/StudentDashboard.Repertoire';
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
 * and the repertoire; the right column holds billing, activity, streak with
 * achievements and the song of the week. On phones the two columns stack in
 * that order, with a streak / songs / mastered strip under today's practice.
 */
export const StudentDashboard = ({ home, now, fullName, email, billing = null }: Props) => (
  <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
    <StudentGreeting fullName={fullName} email={email} now={now} />
    <DashboardMobileHeader fullName={fullName} email={email} now={now} />
    <div className="ui-student-secondary">
      <div className="ui-student-col">
        <StudentCountdown lesson={home.nextLesson} week={home.week} now={now} />
        <StudentPracticeSet
          items={home.practiceSet}
          minutesToday={home.minutesToday}
          lesson={home.nextLesson}
        />
        <StudentKpiStrip
          streak={home.streak}
          songs={home.repertoire.length}
          mastered={home.repertoire.filter((s) => s.status === 'mastered').length}
        />
        <StudentLastLessonCard lesson={home.lastLesson} homework={home.homework} />
        <StudentRepertoireCard songs={home.repertoire} agoBySong={home.agoBySong} />
      </div>
      <div className="ui-student-col">
        {/* The billing card is owned by the billing area: only its place is set here. */}
        {billing && <BillingHomeCard summary={billing} href="/dashboard/billing" />}
        <StudentActivityCard items={home.activity} now={now} />
        <StudentProgressCard streak={home.streak} {...home.achievements} />
        <StudentSongOfWeekCard />
      </div>
    </div>
  </div>
);
