import { getTranslations } from 'next-intl/server';

import { isModuleEnabled } from '@/lib/config/modules';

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
 * Design v2 1f: a phone keeps attendance and repertoire. With both modules off,
 * whatever tiles there are stay on the phone rather than none.
 */
const withPhoneTiles = (tiles: StatTileData[], phone: StatTileData[]): StatTileData[] =>
  tiles.some((tile) => phone.includes(tile))
    ? tiles.map((tile) => (phone.includes(tile) ? tile : { ...tile, isDesktopOnly: true }))
    : tiles;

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

  const hasLessons = isModuleEnabled('lessons');
  const practiceTile: StatTileData =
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
        };
  const attendanceTile: StatTileData = {
    label: t('detailTileAttendance'),
    value: stats.attendance == null ? '—' : `${stats.attendance}%`,
    unit: t('detailTileLastN', { count: stats.attended }),
    tone: isLowAttendance ? 'danger' : 'success',
  };
  const repertoireTile: StatTileData = {
    label: t('detailTileRepertoire'),
    value: String(stats.repertoire),
    unit: t('detailTileSongs'),
    tone: 'neutral',
  };
  const lessonsTile: StatTileData = {
    label: t('detailTileLessons'),
    value: String(stats.lessonsCompleted),
    unit: t('detailTileCompleted'),
    tone: 'neutral',
  };

  // A tile counts another module's data: with that module off it is left out.
  const tiles = [
    ...(isModuleEnabled('practice') ? [practiceTile] : []),
    ...(hasLessons ? [attendanceTile] : []),
    ...(isModuleEnabled('repertoire') ? [repertoireTile] : []),
    ...(hasLessons ? [lessonsTile] : []),
  ];
  if (tiles.length === 0) return null;

  return <StudentStatTiles tiles={withPhoneTiles(tiles, [attendanceTile, repertoireTile])} />;
};
