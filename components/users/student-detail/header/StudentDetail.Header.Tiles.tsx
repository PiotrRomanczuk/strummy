import { getTranslations } from 'next-intl/server';

import { StudentStatTiles, type StatTileData } from '../practice/StudentDetail.StatTiles';

export type StudentHeaderStats = {
  streak: number;
  daysSincePractice: number | null;
  attendance: number | null;
  attended: number;
  repertoire: number;
  lessonsCompleted: number;
};

/**
 * The four tiles of design v2 1a. Flag rules are unchanged: with no streak and
 * an at-risk student the first tile turns into "Last practised" in the danger
 * tone; attendance under 70% is danger too.
 */
export const StudentHeaderTiles = async ({
  stats,
  isAtRisk,
}: {
  stats: StudentHeaderStats;
  isAtRisk: boolean;
}) => {
  const t = await getTranslations('Users');
  const isLowAttendance = stats.attendance != null && stats.attendance < 70;

  const tiles: StatTileData[] = [
    stats.streak > 0 || !isAtRisk
      ? {
          label: t('detailTileStreak'),
          value: String(stats.streak),
          unit: t('detailTileDays', { count: stats.streak }),
          tone: 'gold',
        }
      : {
          label: t('detailTileLastPracticed'),
          value: stats.daysSincePractice == null ? '—' : String(stats.daysSincePractice),
          unit:
            stats.daysSincePractice == null
              ? t('detailTileNoPracticeYet')
              : t('detailTileDaysAgo', { count: stats.daysSincePractice }),
          tone: 'danger',
        },
    {
      label: t('detailTileAttendance'),
      value: stats.attendance == null ? '—' : `${stats.attendance}%`,
      unit: t('detailTileLastN', { count: stats.attended }),
      tone: isLowAttendance ? 'danger' : 'success',
    },
    {
      label: t('detailTileRepertoire'),
      value: String(stats.repertoire),
      unit: t('detailTileSongs'),
      tone: 'neutral',
    },
    {
      label: t('detailTileLessons'),
      value: String(stats.lessonsCompleted),
      unit: t('detailTileCompleted'),
      tone: 'neutral',
    },
  ];

  return <StudentStatTiles tiles={tiles} />;
};
