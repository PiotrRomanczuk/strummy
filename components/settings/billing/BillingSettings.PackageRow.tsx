import { useLocale, useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatPln } from '@/lib/services/billing/package-price';
import type { LessonPackage } from '@/lib/services/billing/billing-queries';

type Props = {
  pkg: LessonPackage;
  isPending: boolean;
  onEdit: () => void;
  onToggle: () => void;
};

const PHONE_OUTLINE = 'max-sm:flex-1 max-sm:border-border max-sm:bg-card max-sm:text-foreground';

/** One package: name, "Wyłączony" badge, lessons · price, Edit and On/Off (two equal buttons on a phone). */
export const BillingSettingsPackageRow = ({ pkg, isPending, onEdit, onToggle }: Props) => {
  const t = useTranslations('Billing');
  const locale = useLocale();

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="m-0 flex items-center gap-2 text-sm font-semibold">
          <span className="truncate">{pkg.name}</span>
          {!pkg.isActive && <Badge variant="secondary">{t('packageInactive')}</Badge>}
        </p>
        <p className="m-0 text-[13px] tabular-nums text-muted-foreground">
          {t('packageLessons', { count: pkg.lessonCount })} · {formatPln(pkg.priceCents, locale)}
          {pkg.validDays !== null && ` · ${t('validForDays', { count: pkg.validDays })}`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" className={PHONE_OUTLINE} onClick={onEdit}>
          {t('edit')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className={PHONE_OUTLINE}
          disabled={isPending}
          onClick={onToggle}
        >
          {pkg.isActive ? t('switchOff') : t('switchOn')}
        </Button>
      </div>
    </div>
  );
};
