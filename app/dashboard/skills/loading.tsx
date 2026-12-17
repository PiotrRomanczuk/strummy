import '@/app/design-tokens.css';

import { useTranslations } from 'next-intl';

import { themeFontClass } from '@/components/shared/fonts.constants';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const TILE = 'h-[70px] rounded-xl bg-[var(--rule-2)] md:h-[104px]';

/** Skeleton of the quiz home: header, tiles, goal card, modes. */
export default function Loading() {
  const t = useTranslations('Loading');
  return (
    <div className={cn(themeFontClass, 'min-h-full')}>
      <div role="status" aria-busy="true" className="ui-quiz-home">
        <span className="sr-only">{t('label')}</span>
        <div className="space-y-3">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="ui-quiz-stats">
          <Skeleton className={TILE} />
          <Skeleton className={TILE} />
          <Skeleton className={TILE} />
          <Skeleton className={cn(TILE, 'ui-quiz-stat-extra')} />
        </div>
        <Skeleton className="h-[110px] rounded-xl bg-[var(--rule-2)]" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Skeleton className="h-[130px] rounded-xl bg-[var(--rule-2)]" />
          <Skeleton className="h-[130px] rounded-xl bg-[var(--rule-2)]" />
        </div>
      </div>
    </div>
  );
}
