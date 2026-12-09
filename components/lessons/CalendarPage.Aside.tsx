import { getTranslations } from 'next-intl/server';

import { AttendanceReview } from '@/components/lessons/attendance/AttendanceReview';
import { CalendarWebhookControl } from '@/components/lessons/integrations/CalendarWebhookControl';
import { HistoricalCalendarSync } from '@/components/lessons/integrations/HistoricalCalendarSync';
import { IntegrationsSection } from '@/components/settings/IntegrationsSection';
import type { LessonRow } from '@/lib/services/lessons-queries';

/** Staff column next to the grid (below it on a phone): attendance review and integrations. */
export const CalendarPageAside = async ({
  lessons,
  month,
  now,
  isGoogleConnected,
  pendingConflictsCount,
}: {
  lessons: LessonRow[];
  month: Date;
  now: Date;
  isGoogleConnected: boolean;
  pendingConflictsCount: number | null;
}) => {
  const t = await getTranslations('Calendar');
  return (
    <aside className="min-w-0 space-y-4">
      <div id="odbyte-lekcje" className="scroll-mt-4">
        <AttendanceReview lessons={lessons} month={month} now={now} />
      </div>
      <IntegrationsSection
        isGoogleConnected={isGoogleConnected}
        pendingConflictsCount={pendingConflictsCount}
      />
      {isGoogleConnected ? (
        <>
          <CalendarWebhookControl />
          <HistoricalCalendarSync />
        </>
      ) : (
        <div className="rounded-[10px] border border-dashed border-[var(--rule)] p-8 text-center font-[family-name:var(--serif)] text-sm italic text-[var(--ink-4)]">
          {t('connectPrompt')}
        </div>
      )}
    </aside>
  );
};
