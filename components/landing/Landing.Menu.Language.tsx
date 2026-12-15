'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { updateLocaleAction } from '@/app/actions/profile-settings';
import { Button } from '@/components/ui/button';
import { LOCALES, type AppLocale } from '@/i18n/locales';

/** Segmented language switch inside the phone menu. */
export const LandingMenuLanguage = () => {
  const locale = useLocale();
  const t = useTranslations('LanguageToggle');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const setLocale = (next: AppLocale) => {
    if (next === locale) return;
    startTransition(async () => {
      await updateLocaleAction(next);
      router.refresh();
    });
  };

  return (
    <div className="mt-6 flex items-center justify-between gap-3">
      <span className="text-sm text-[var(--ink-3)]">{t('label')}</span>
      <div role="group" aria-label={t('label')} className="flex gap-1">
        {LOCALES.map((code) => (
          <Button
            key={code}
            size="sm"
            variant={code === locale ? 'default' : 'outline'}
            aria-pressed={code === locale}
            disabled={isPending}
            onClick={() => setLocale(code)}
          >
            {t(code === 'en' ? 'english' : 'polish')}
          </Button>
        ))}
      </div>
    </div>
  );
};
