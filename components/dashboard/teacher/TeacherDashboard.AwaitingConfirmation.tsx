import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';

/** Gold alert "N lekcji do potwierdzenia" with one action to the calendar's review. Hidden at zero. */
export const AwaitingConfirmationCard = async ({ count }: { count: number }) => {
  if (count === 0) return null;
  const t = await getTranslations('TeacherHome');
  return (
    <div
      data-testid="awaiting-confirmation-card"
      className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-4 py-3 text-[var(--ink)]"
    >
      <div>
        <b className="font-semibold">{t('lessonsToConfirm', { count })}</b>
        <div className="text-[12.5px] text-[var(--ink-3)]">{t('lessonsToConfirmHint')}</div>
      </div>
      <Button asChild size="sm">
        <Link href="/dashboard/calendar">{t('lessonsToConfirmAction')}</Link>
      </Button>
    </div>
  );
};
