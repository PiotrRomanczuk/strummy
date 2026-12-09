import { useTranslations } from 'next-intl';

/** Keys the teacher's view words in the third person (`ChordMap.staff.*`). */
const STAFF_KEYS: readonly string[] = [
  'lead',
  'leadNoSongs',
  'playableLabel',
  'summaryLine',
  'whatIf',
  'nextHint',
  'tileKnown',
  'tileWhatIf',
  'songsPlayable',
  'songsEmpty',
];

/**
 * `t` for the chord map: a teacher or admin looking at a student's map gets
 * the third-person variant of the texts that address "you" (`staff.<key>`).
 */
export function useChordMapText(isStaff: boolean) {
  const t = useTranslations('ChordMap');
  return (key: string, values?: Record<string, string | number>) =>
    t(isStaff && STAFF_KEYS.includes(key) ? `staff.${key}` : key, values);
}
