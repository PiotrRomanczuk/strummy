import { useTranslations } from 'next-intl';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

function Bone({ className }: { className?: string }) {
  return <Skeleton className={cn('h-3 rounded-md bg-[var(--rule-2)]', className)} />;
}

const ROW_LABEL_WIDTHS = ['w-[90px]', 'w-[120px]', 'w-[70px]'];

/**
 * Placeholder of the settings page while it loads (design v2 "Ustawienia", 1e):
 * a heading and a card of label + field rows. Server-safe, used by `loading.tsx`.
 */
export function SettingsSkeleton() {
  const t = useTranslations('Loading');

  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-4 px-4 py-6 min-[860px]:px-10 min-[860px]:py-8"
    >
      <span className="sr-only">{t('label')}</span>
      <Bone className="h-6 w-40" />
      <div className="max-w-[720px] rounded-xl border border-[var(--rule)] bg-[var(--card)]">
        {ROW_LABEL_WIDTHS.map((width) => (
          <div
            key={width}
            className="grid gap-1.5 px-[18px] py-3.5 md:grid-cols-[180px_minmax(0,1fr)] md:items-center md:gap-4 [&+&]:border-t [&+&]:border-[var(--rule-2)]"
          >
            <Bone className={width} />
            <Bone className="h-10 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
