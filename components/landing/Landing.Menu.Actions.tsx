import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/** Demo and sign-in buttons pinned to the bottom of the phone menu (design 1c). */
export const LandingMenuActions = () => {
  const t = useTranslations('Landing.nav');

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--rule)] p-5">
      <Button asChild size="lg">
        <Link href="/sign-in?demo=true">{t('getStarted')}</Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link href="/sign-in">{t('signIn')}</Link>
      </Button>
    </div>
  );
};
