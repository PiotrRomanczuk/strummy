import { useTranslations } from 'next-intl';
import { ToneBadge, type Tone } from '@/components/shared/ToneBadge';
import { levelLabel } from '@/components/shared/level-label.helpers';

/** Design v2: beginner green, intermediate gold, everything else neutral. */
const LEVEL_TONES: Record<string, Tone> = {
  beginner: 'success',
  intermediate: 'gold',
};

/** The one place a theory course level becomes a badge (list card, course page). */
export function TheoryLevelBadge({ level }: { level: string }) {
  const t = useTranslations('Theory');
  return <ToneBadge tone={LEVEL_TONES[level] ?? 'neutral'}>{levelLabel(level, t)}</ToneBadge>;
}
