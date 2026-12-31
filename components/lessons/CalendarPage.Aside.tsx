import { AttendanceReview } from '@/components/lessons/attendance/AttendanceReview';
import { CalendarIntegrations } from '@/components/lessons/integrations/CalendarIntegrations';
import type { LessonRow } from '@/lib/services/lessons-queries';

/** Staff column next to the grid (below it on a phone): attendance review and integrations. */
export const CalendarPageAside = ({
  lessons,
  month,
  now,
  canCount,
  isGoogleConnected,
  pendingConflictsCount,
  isWebhookEnabled,
  canConnectGoogle,
}: {
  lessons: LessonRow[];
  month: Date;
  now: Date;
  /** The viewer runs billing: a missed lesson can be counted. */
  canCount: boolean;
  isGoogleConnected: boolean;
  pendingConflictsCount: number | null;
  isWebhookEnabled: boolean;
  canConnectGoogle: boolean;
}) => (
  <aside className="min-w-0 space-y-4">
    <div id="odbyte-lekcje" className="scroll-mt-4">
      <AttendanceReview lessons={lessons} month={month} now={now} canCount={canCount} />
    </div>
    <CalendarIntegrations
      isGoogleConnected={isGoogleConnected}
      pendingConflictsCount={pendingConflictsCount}
      isWebhookEnabled={isWebhookEnabled}
      canConnectGoogle={canConnectGoogle}
    />
  </aside>
);
