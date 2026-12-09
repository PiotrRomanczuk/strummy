'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { QuizHistoryRing } from './QuizHistory.Ring';
import { pickMastery, type MasteryMode } from './quiz-history.helpers';

export type NamedChord = { chordId: string; name: string; pct: number; attempts: number };

const MODES: MasteryMode[] = ['weakest', 'best'];

/** "Opanowanie akordów": toggle between the 12 weakest and 12 best chords, or the empty state. */
export function QuizHistoryMastery({
  chords,
  quizHref,
}: {
  chords: NamedChord[];
  quizHref: string;
}) {
  const t = useTranslations('Skills');
  const [mode, setMode] = useState<MasteryMode>('weakest');
  const shown = useMemo(() => pickMastery(chords, mode), [chords, mode]);

  return (
    <section className="rounded-xl border border-border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-base font-semibold">{t('historyMastery')}</h2>
          <p className="mt-0.5 text-xs text-[var(--ink-4)]">{t('historyMasterySub')}</p>
        </div>
        {chords.length > 0 && (
          <div
            role="group"
            aria-label={t('historyMastery')}
            className="inline-flex rounded-lg border border-border bg-[var(--rule-2)] p-0.5"
          >
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  'rounded-md px-3 py-1 text-[12.5px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 max-md:min-h-9',
                  mode === m
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-[var(--ink-3)] hover:text-foreground'
                )}
              >
                {t(m === 'weakest' ? 'historyModeWeakest' : 'historyModeBest')}
              </button>
            ))}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="mt-4 flex flex-col items-start gap-3">
          <p className="font-serif text-[13px] italic text-[var(--ink-4)]">{t('historyEmpty')}</p>
          <Button asChild size="sm">
            <Link href={quizHref}>{t('historyPlay')}</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4 lg:grid-cols-6">
          {shown.map((c) => (
            <QuizHistoryRing key={c.chordId} name={c.name} pct={c.pct} />
          ))}
        </div>
      )}
    </section>
  );
}
