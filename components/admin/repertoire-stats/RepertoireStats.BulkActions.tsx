'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { PenLine, Sparkles } from 'lucide-react';

import { fillAllFromRecording } from '@/app/actions/song-fill';
import { acceptConfidentSuggestions } from '@/app/actions/song-suggestions';
import { CONFIDENT } from '@/lib/song-suggestions/fields';

type Props = { fillValues: number; confidentAi: number };
type Kind = 'fill' | 'ai';

const BUTTON =
  'inline-flex min-h-9 max-md:min-h-11 items-center gap-1.5 rounded-lg border px-3 text-[13px] disabled:opacity-60';

/** One click for many proposals — still confirmed first, still only into empty fields. */
export function RepertoireStatsBulkActions({ fillValues, confidentAi }: Props) {
  const t = useTranslations('RepertoireStats.quality.bulk');
  const router = useRouter();
  const [confirming, setConfirming] = useState<Kind | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const run = (kind: Kind) =>
    startSaving(async () => {
      setMessage(null);
      setFailure(null);
      const result =
        kind === 'fill'
          ? await fillAllFromRecording()
          : await acceptConfidentSuggestions({ minConfidence: CONFIDENT });
      setConfirming(null);
      if (!result.ok) {
        const key = t.has(`error.${result.error}`) ? result.error : 'save-failed';
        return setFailure(t(`error.${key}`));
      }
      const summary =
        'filled' in result
          ? t('filled', { count: result.filled })
          : t('accepted', { count: result.accepted, stale: result.stale });
      setMessage(
        result.failed > 0 ? `${summary} ${t('failedSome', { count: result.failed })}` : summary
      );
      router.refresh();
    });
  if (fillValues === 0 && confidentAi === 0 && !message && !failure) return null;
  const actions: { kind: Kind; count: number; icon: typeof PenLine }[] = [
    { kind: 'fill', count: fillValues, icon: PenLine },
    { kind: 'ai', count: confidentAi, icon: Sparkles },
  ];
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-4 md:p-5">
      {actions
        .filter((action) => action.count > 0)
        .map(({ kind, count, icon: Icon }) =>
          confirming === kind ? (
            <span
              key={kind}
              role="group"
              aria-label={t('confirmLabel')}
              className="flex w-full flex-wrap items-center gap-3 rounded-lg border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-4 py-3"
            >
              <span className="mr-auto text-[13px]">
                {t(`${kind}Confirm`, { count, percent: CONFIDENT * 100 })}
              </span>
              <button
                type="button"
                onClick={() => run(kind)}
                disabled={isSaving}
                className={`${BUTTON} border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]`}
              >
                {isSaving ? t('saving') : t('save')}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(null)}
                disabled={isSaving}
                className={`${BUTTON} border-[var(--rule)] text-[var(--ink-3)]`}
              >
                {t('cancel')}
              </button>
            </span>
          ) : (
            <button
              key={kind}
              type="button"
              onClick={() => setConfirming(kind)}
              className={`${BUTTON} border-[var(--gold)] text-[var(--gold-2)] hover:bg-[var(--gold-tint)]`}
            >
              <Icon aria-hidden className="size-3.5" />
              {t(kind, { count, percent: CONFIDENT * 100 })}
            </button>
          )
        )}
      {message && (
        <span role="status" className="text-[13px] text-[var(--success)]">
          {message}
        </span>
      )}
      {failure && (
        <span role="alert" className="text-[13px] text-[var(--danger)]">
          {failure}
        </span>
      )}
    </div>
  );
}
