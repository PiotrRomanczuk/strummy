import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { PickMark } from '@/components/shared/BrandMark';
import { Button } from '@/components/ui/button';

const SETTINGS_PATH = '/dashboard/settings/notifications';
const SIGN_IN_HREF = `/sign-in?redirect=${SETTINGS_PATH}`;

/**
 * Before the change: one button that makes it and a way to all settings. The button is a
 * plain form, so it needs no script and nothing happens by only opening the page.
 */
export function UnsubscribeConfirm({ token, isSignedIn }: { token: string; isSignedIn: boolean }) {
  const t = useTranslations('Unsubscribe');
  const lang = useLocale();

  return (
    <div className="mt-6 flex flex-col gap-2">
      <form
        method="post"
        action={`/api/notifications/unsubscribe?token=${encodeURIComponent(token)}&lang=${lang}`}
      >
        <Button type="submit" size="lg" className="w-full">
          {t('confirmCta')}
        </Button>
      </form>
      <Button asChild size="lg" variant="secondary" className="w-full">
        <Link href={isSignedIn ? SETTINGS_PATH : SIGN_IN_HREF}>{t('allSettingsCta')}</Link>
      </Button>
    </div>
  );
}

/** Signed in: settings + back to the panel. Signed out: one button that goes to sign-in. */
export function UnsubscribeActions({ isSignedIn }: { isSignedIn: boolean }) {
  const t = useTranslations('Unsubscribe');

  return (
    <div className="mt-6 flex flex-col gap-2">
      {isSignedIn ? (
        <>
          <Button asChild size="lg" className="w-full">
            <Link href={SETTINGS_PATH}>{t('settingsCta')}</Link>
          </Button>
          <Button asChild size="lg" variant="secondary" className="w-full">
            <Link href="/dashboard">{t('dashboardCta')}</Link>
          </Button>
        </>
      ) : (
        <Button asChild size="lg" className="w-full">
          <Link href={SIGN_IN_HREF}>{t('signInCta')}</Link>
        </Button>
      )}
    </div>
  );
}

/** Logo row above the card; links to the home page. */
export function UnsubscribeBrand() {
  const t = useTranslations('Unsubscribe');

  return (
    <Link
      href="/"
      aria-label={t('logoLabel')}
      className="mb-6 flex items-center gap-2.5 text-[var(--ink)] no-underline"
    >
      <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-[var(--gold)] to-[var(--gold-2)]">
        <PickMark size={18} stroke="#fff" />
      </span>
      <span className="font-serif text-[21px] font-medium tracking-[-0.01em]">Strummy</span>
    </Link>
  );
}
