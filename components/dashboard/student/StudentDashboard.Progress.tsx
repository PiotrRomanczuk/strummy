import { getTranslations } from 'next-intl/server';

import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

import { nextStreakBadge, STREAK_BADGES, type Achievement } from './student-home.helpers';

type Props = { streak: number; featured: Achievement[]; unlocked: number; total: number };

const EYEBROW =
  'font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase';

/** One card: the practice streak with its badges, then the achievements closest to done. */
export async function StudentProgressCard({ streak, featured, unlocked, total }: Props) {
  const t = await getTranslations('StudentHome');
  const { target, remaining } = nextStreakBadge(streak);

  return (
    <Card className="gap-0 p-4">
      <div className="flex items-center justify-between">
        <div className={EYEBROW}>{t('streak')}</div>
        <span className="font-[family-name:var(--mono)] text-[12px] text-[var(--ink-4)]">
          {t('streakGoal', { target })}
        </span>
      </div>
      <div className="mt-1 font-[family-name:var(--serif)] text-[28px]">
        {streak}{' '}
        <span className="text-[16px] text-[var(--ink-4)]">{t('days', { count: streak })}</span>
      </div>
      <div className="text-[12.5px] text-[var(--ink-3)]">
        {t('nextBadge', { remaining })} {t('badgeName', { target })}
      </div>
      <ul className="mt-3 flex list-none gap-2 p-0">
        {STREAK_BADGES.map((b) => (
          <li
            key={b}
            aria-label={t('badgeName', { target: b })}
            className={cn(
              'grid size-10 place-items-center rounded-full border-[1.5px] font-[family-name:var(--mono)] text-[11px] font-medium',
              streak >= b
                ? 'border-[var(--gold)] bg-[var(--gold-tint)] text-[var(--gold-2)]'
                : 'border-[var(--rule)] text-[var(--ink-4)]'
            )}
          >
            {b}
          </li>
        ))}
      </ul>

      <hr className="my-4 border-[var(--rule)]" />
      <div className="flex items-center justify-between">
        <div className={EYEBROW}>{t('achievements')}</div>
        <span className="font-[family-name:var(--mono)] text-[12px] text-[var(--ink-4)]">
          {unlocked}/{total}
        </span>
      </div>
      <div className="mt-2 flex flex-col gap-1.5">
        {featured.map((a) => (
          <div key={a.key} className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0">{t(`ach.${a.key}`)}</span>
            {a.isUnlocked ? (
              <span className="text-[12px] whitespace-nowrap text-[var(--success)]">
                {t('unlocked')}
              </span>
            ) : (
              <span className="font-[family-name:var(--mono)] text-[12px] whitespace-nowrap text-[var(--ink-4)]">
                {a.progress}/{a.max}
              </span>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
