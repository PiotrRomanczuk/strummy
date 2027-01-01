'use client';

import { AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { PresetsFailure } from './useFretboardPresets';

const MESSAGE_KEY = {
  list: 'listFailed',
  save: 'saveFailed',
  remove: 'removeFailed',
} as const;

/** Design v2 1f: a danger bar with a "Retry" link. A failed preset action is never silent. */
export const FretboardPresetsAlert = ({
  failure,
  onRetry,
  onDismiss,
}: {
  failure: Exclude<PresetsFailure, null>;
  onRetry: () => void;
  onDismiss: () => void;
}) => {
  const t = useTranslations('Fretboard.presets');
  return (
    <div
      role="alert"
      data-testid="fb-presets-error"
      className="flex basis-full items-center gap-2 rounded-[9px] border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-3 py-2 text-[13px] text-[var(--danger)]"
    >
      <AlertCircle size={16} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">{t(MESSAGE_KEY[failure])}</span>
      <button
        type="button"
        onClick={onRetry}
        data-testid="fb-presets-retry"
        className="inline-flex min-h-11 items-center px-2 font-medium underline underline-offset-2 md:min-h-8"
      >
        {t('retry')}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="inline-flex min-h-11 items-center px-2 md:min-h-8"
      >
        {t('dismiss')}
      </button>
    </div>
  );
};
