import Link from 'next/link';
import { Check } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { PracticeSetItem } from '@/lib/services/student-home-queries';

/** One open assignment: done-today circle, key, title with its caption, minutes, action. */
export async function StudentPracticeRow({ item }: { item: PracticeSetItem }) {
  const t = await getTranslations('StudentHome');
  const action = item.isSong ? t('practiceAction') : t('openAction');

  return (
    <div className="flex items-center gap-3 border-t border-[var(--rule)] px-4 py-3">
      <span
        aria-hidden="true"
        className={cn(
          'grid size-5 flex-none place-items-center rounded-full border-[1.5px]',
          item.isDoneToday
            ? 'border-[var(--gold-2)] bg-[var(--gold-2)]'
            : 'border-[var(--ink-4)] bg-transparent'
        )}
      >
        {item.isDoneToday && <Check size={11} className="text-white" strokeWidth={2.6} />}
      </span>
      <span className="w-11 flex-none font-[family-name:var(--mono)] text-[10px] font-medium tracking-[.08em] text-[var(--ink-4)] uppercase">
        {item.musicalKey ? `${t('key')} ${item.musicalKey}` : '—'}
      </span>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'truncate',
            item.isSong && 'italic',
            item.isDoneToday && 'text-[var(--ink-4)] line-through'
          )}
        >
          {item.title}
        </div>
        {item.sub && <div className="truncate text-[12px] text-[var(--ink-3)]">{item.sub}</div>}
      </div>
      <span className="font-[family-name:var(--mono)] text-[12px] text-[var(--ink-4)]">
        {t('minutesShort', { minutes: item.minutes })}
      </span>
      <Button asChild variant="secondary" size="sm">
        <Link
          href={`/dashboard/assignments/${item.assignmentId}`}
          aria-label={t('openPiece', { title: item.title })}
        >
          {action}
        </Link>
      </Button>
    </div>
  );
}
