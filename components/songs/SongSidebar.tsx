import { getLocale, getTranslations } from 'next-intl/server';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import type { SongLearner, SongUsageStats } from '@/lib/services/song-detail-queries';

import { Card, CardHeader, STAGES, stageLabelKey } from './SongPrimitives';
import { SongSidebarRow } from './SongSidebar.Row';
import { firstNameWithInitial, monthYear } from './song-format.helpers';

export { QuickAssignCard } from './SongSidebar.QuickAssignCard';
export { RelatedCard } from './SongSidebar.RelatedCard';
export { YourProgressCard } from './SongSidebar.YourProgressCard';

/** "Usage" — key/value rows (design v2 1a): what the song is doing in the teacher's library. */
export const UsageCard = async ({ stats }: { stats: SongUsageStats }) => {
  const [t, locale] = await Promise.all([getTranslations('Songs'), getLocale()]);
  return (
    <Card>
      <CardHeader eyebrow={t('usageEyebrow')} title={t('usageTitle')} />
      <div className="px-5 pb-4 md:px-6">
        <SongSidebarRow label={t('statAssignedTo')}>
          {stats.assignedTo} {t('unitStudents')}
        </SongSidebarRow>
        <SongSidebarRow label={t('statLessonsFeaturedIn')}>
          {stats.usedInLessons} {t('unitLessons')}
        </SongSidebarRow>
        <SongSidebarRow label={t('statInLibrarySince')}>
          {monthYear(stats.inLibrarySince, t, locale)}
        </SongSidebarRow>
        <SongSidebarRow label={t('statAvgMastery')}>{stats.avgMastery}%</SongSidebarRow>
      </div>
    </Card>
  );
};

/** What share of the way a stage is: the first stage 0 %, the last 100 %. */
const stagePercent = (status: SongLearner['status']): number =>
  Math.round((STAGES.findIndex((s) => s.key === status) / (STAGES.length - 1)) * 100);

/** "Learning · N" — who has the song, at which stage and how far along. */
type LearnersProps = {
  /** The first few, most practised first. */
  learners: SongLearner[];
  /** All who are learning the song. */
  total: number;
};

export const LearnersCard = async ({ learners, total }: LearnersProps) => {
  const [t, d] = await Promise.all([getTranslations('Songs'), getTranslations('Songs.detailPage')]);
  return (
    <Card>
      <CardHeader eyebrow={d('learnersEyebrow', { count: total })} title={t('studentsTitle')} />
      <div className="px-5 pb-4 md:px-6">
        {learners.length === 0 ? (
          <p className="m-0 pb-3 font-serif text-sm italic text-[var(--ink-4)]">
            {t('noActiveLearners')}
          </p>
        ) : (
          learners.map((row) => (
            <div
              key={row.studentId}
              className="flex items-center gap-2.5 border-t border-[var(--rule)] py-2.5 first:border-t-0"
            >
              <StudentInitials name={row.fullName} email={row.email} size={28} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">
                  {firstNameWithInitial(row.fullName, row.email ?? t('studentFallback'))}
                </div>
                <div className="text-xs text-[var(--ink-4)]">{t(stageLabelKey(row.status))}</div>
              </div>
              <span className="font-mono text-xs text-[var(--ink-3)]">
                {stagePercent(row.status)}%
              </span>
            </div>
          ))
        )}
      </div>
    </Card>
  );
};
