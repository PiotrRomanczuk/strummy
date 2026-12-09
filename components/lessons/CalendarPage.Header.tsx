import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';

/** Eyebrow, title, subtitle and (staff) "+ New lesson". */
export const CalendarPageHeader = async ({ canCreate }: { canCreate: boolean }) => {
  const t = await getTranslations('Calendar');
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
          {t('toolsEyebrow')}
        </div>
        <h1 className="mb-1.5 mt-1 font-[family-name:var(--serif)] text-[32px] font-normal italic tracking-[-0.02em] md:text-[40px]">
          {t('pageTitle')}
        </h1>
        <p className="m-0 text-[13px] text-[var(--ink-3)]">{t('pageSubtitle')}</p>
      </div>
      {canCreate && (
        <Button asChild className="shrink-0">
          <Link href="/dashboard/lessons/new">{t('newLesson')}</Link>
        </Button>
      )}
    </div>
  );
};
