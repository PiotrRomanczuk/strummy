import type {
  AtRiskStudent,
  OverdueAssignmentRow,
  Utilization,
  WeekDensityDay,
} from '@/lib/services/teacher-dashboard-backfill-queries';
import type {
  LibrarySong,
  StudioStudent,
  WeekComparison,
} from '@/lib/services/teacher-dashboard-studio-queries';
import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import type { UnclaimedStudent } from '@/lib/services/teacher-dashboard-accounts-queries';
import type { StudentToInvite } from '@/lib/services/teacher-invite-queries';
import type { DayLesson } from '@/lib/services/teacher-dashboard-queries';

import { DashboardMobileHeader } from '../DashboardMobileHeader';
import { buildAttentionFlags } from './teacher-attention.helpers';
import { TeacherDaySpine } from './day-spine/TeacherDaySpine';
import { TeacherGreeting } from './TeacherGreeting';
import { SongLibraryCard } from './TeacherDashboard.Library';
import { TeacherMobileTop } from './mobile/TeacherDashboard.Mobile';
import { AwaitingConfirmationCard } from './TeacherDashboard.AwaitingConfirmation';
import { NewStudioCards } from './TeacherDashboard.NewStudio';
import { NeedsAttentionCard } from './TeacherDashboard.NeedsAttention';
import { StudioRosterCard } from './TeacherDashboard.Roster';
import { UnclaimedStudentsCard } from './unclaimed/TeacherDashboard.Unclaimed';
import { WeekCompareCard } from './TeacherDashboard.WeekCompare';
import { WeekDensityCard } from './TeacherDashboard.WeekDensity';
import { summariseActiveLessons } from './teacher-format.helpers';
import { unclaimedRows } from './unclaimed/teacher-unclaimed.helpers';
import { practiceTier } from '@/lib/services/student-health.helpers';

type Props = {
  fullName: string | null;
  email: string;
  now: Date;
  lessons: DayLesson[];
  atRisk: AtRiskStudent[];
  overdueAssignments?: OverdueAssignmentRow[];
  /** Students who have not claimed their account: invited or not, they cannot log practice. */
  unclaimed?: UnclaimedStudent[];
  /** Those of them with a lesson behind them and no invitation yet; shown first. */
  toInvite?: StudentToInvite[];
  /** Past lessons with no "took place / did not" answer yet. */
  awaitingConfirmation?: number;
  weekDensity: WeekDensityDay[];
  utilization: Utilization;
  roster: { total: number; rows: StudioStudent[] };
  compare: WeekComparison;
  library: { total: number; songs: LibrarySong[] };
};

const firstName = (name: string | null, email: string | null): string =>
  (name ?? email ?? '').trim().split(/\s+/)[0];

/** Claude Design teacher dashboard: greeting · day spine + side column · roster + library. */
export const TeacherDashboard = ({
  fullName,
  email,
  now,
  lessons,
  atRisk,
  overdueAssignments = [],
  unclaimed = [],
  toInvite = [],
  awaitingConfirmation = 0,
  weekDensity,
  utilization,
  roster,
  compare,
  library,
}: Props) => {
  // "At risk" is days-since-practice only, so it goes dark with practice.
  const practiceFlags = SHOW_PRACTICE_FEATURES ? atRisk : [];
  const top = practiceFlags[0];
  const insight = top
    ? { name: firstName(top.name, top.email), daysSincePractice: top.daysSincePractice }
    : null;
  const stats = summariseActiveLessons(lessons);
  const unclaimedIds = new Set(unclaimed.map((s) => s.studentId));
  const dayLessons = lessons.map((l) => ({
    ...l,
    isUnclaimed: unclaimedIds.has(l.studentId),
    // Red only for the at-risk tier, matching the student's own profile; the
    // 7–13-day "watch" students still appear in Needs attention.
    isAtRisk: practiceFlags.some(
      (r) => r.studentId === l.studentId && practiceTier(r.daysSincePractice) === 'at_risk'
    ),
  }));

  // Nothing yet: no lessons today, no students, no songs. Three cards, one action each.
  const isNewStudio = lessons.length === 0 && roster.total === 0 && library.total === 0;
  const greeting = (
    <div className="hidden md:block">
      <TeacherGreeting
        fullName={fullName}
        email={email}
        now={now}
        stats={stats}
        insight={insight}
      />
    </div>
  );

  if (isNewStudio) {
    return (
      <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
        <DashboardMobileHeader
          fullName={fullName}
          email={email}
          now={now}
          avatarColor="var(--ink-2)"
        />
        {greeting}
        <NewStudioCards />
      </div>
    );
  }

  return (
    <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
      <DashboardMobileHeader
        fullName={fullName}
        email={email}
        now={now}
        avatarColor="var(--ink-2)"
      />
      <div className="md:hidden">
        <TeacherMobileTop
          lessons={dayLessons}
          flags={buildAttentionFlags(practiceFlags, overdueAssignments, now, 3)}
          now={now}
          awaitingConfirmation={awaitingConfirmation}
        />
      </div>
      {greeting}
      <div className="ui-grid-hero">
        <div className="hidden min-w-0 md:block">
          <TeacherDaySpine lessons={dayLessons} now={now} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <div className="hidden md:block">
            <AwaitingConfirmationCard count={awaitingConfirmation} />
          </div>
          <div className="hidden md:block">
            <NeedsAttentionCard atRisk={practiceFlags} overdue={overdueAssignments} now={now} />
          </div>
          <UnclaimedStudentsCard rows={unclaimedRows(unclaimed, toInvite)} />
          <WeekDensityCard
            days={weekDensity}
            now={now}
            teachingHours={compare.teachingHours.curr}
            utilizationPct={utilization.pct}
          />
          <WeekCompareCard data={compare} />
        </div>
      </div>
      <div className="ui-grid-2 mt-5">
        <StudioRosterCard total={roster.total} rows={roster.rows} now={now} />
        <SongLibraryCard total={library.total} songs={library.songs} />
      </div>
    </div>
  );
};
