'use client';

import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { updateLocaleAction } from '@/app/actions/profile-settings';
import { LOCALES, isAppLocale } from '@/i18n/locales';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SettingsRow } from '../Settings.Card';

type Result = 'saved' | 'error' | null;

/**
 * Language choice on the profile card. Until 2026-11 the only switch sat in
 * the sidebar's account menu, where a student who landed in the wrong
 * language had no reason to look. It applies at once, so it is not part of the
 * profile form's submit (and not of its "unsaved changes") and confirms itself
 * beside the field.
 */
export const LanguageField = () => {
  const t = useTranslations('Settings');
  const tLang = useTranslations('LanguageToggle');
  const locale = useLocale();
  const router = useRouter();
  const selectId = useId();
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<Result>(null);

  const change = (next: string) => {
    if (!isAppLocale(next) || next === locale) return;
    setResult(null);
    startTransition(async () => {
      const outcome = await updateLocaleAction(next);
      setResult(outcome.error ? 'error' : 'saved');
      router.refresh();
    });
  };

  return (
    <SettingsRow label={t('fieldLanguage')} htmlFor={selectId} hint={t('fieldLanguageHint')}>
      <div className="flex flex-wrap items-center gap-3">
        <Select value={locale} disabled={isPending} onValueChange={change}>
          <SelectTrigger
            id={selectId}
            data-testid="settings-language"
            className="h-11 w-full max-w-[200px] text-base md:text-sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOCALES.map((code) => (
              <SelectItem key={code} value={code}>
                {tLang(code === 'en' ? 'english' : 'polish')}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {result === 'saved' && (
          <span role="status" className="text-[13px] text-[var(--success)]">
            ✓ {t('savedConfirmation')}
          </span>
        )}
        {result === 'error' && (
          <span role="alert" className="text-[13px] text-[var(--danger)]">
            {t('languageSaveError')}
          </span>
        )}
      </div>
    </SettingsRow>
  );
};
