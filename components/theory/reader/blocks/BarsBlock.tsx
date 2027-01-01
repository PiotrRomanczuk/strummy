'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { nameNotes, type NoteNaming } from '@/lib/music-theory/note-naming';
import { cn } from '@/lib/utils';

import { degreeChord, degreeName } from './chapter-blocks.helpers';

/** Home (I), away (IV) and tension (V) get their own tone; every other degree stays quiet. */
const TONE: Record<number, string> = {
  0: 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink)]',
  3: 'border-[var(--gold)]/50 bg-[var(--gold-tint)] text-[var(--gold-ink)]',
  4: 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]',
};
const QUIET = 'border-[var(--rule-2)] bg-[var(--paper)] text-[var(--ink-2)]';

interface BarsBlockProps {
  /** Keys the reader can switch between, English names; empty = degrees only. */
  keys: string[];
  /** Scale degree of each bar, 0 = I. */
  degrees: number[];
}

interface KeySwitchProps {
  keys: string[];
  current: string | null;
  naming: NoteNaming;
  onPick: (key: string) => void;
}

const KeySwitch = ({ keys, current, naming, onPick }: KeySwitchProps) => {
  const t = useTranslations('Theory');
  return (
    <figcaption className="mb-3 flex flex-wrap items-center gap-2">
      <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-4)]">
        {t('blockBarsKey')}
      </span>
      <div className="inline-flex divide-x divide-[var(--rule)] rounded-md border border-[var(--rule)] bg-[var(--card)]">
        {keys.map((option) => (
          <Button
            key={option}
            type="button"
            variant="segment"
            size="segment"
            aria-pressed={option === current}
            onClick={() => onPick(option)}
            className="min-h-11 min-w-11"
          >
            {nameNotes(option, naming)}
          </Button>
        ))}
      </div>
    </figcaption>
  );
};

/** A form as a grid of bars, four to a row: the degree, and the chord it is in the chosen key. */
export const BarsBlock = ({ keys, degrees }: BarsBlockProps) => {
  const t = useTranslations('Theory');
  const naming: NoteNaming = useLocale() === 'pl' ? 'pl' : 'en';
  const [key, setKey] = useState(keys[0] ?? null);

  return (
    <figure
      data-testid="theory-bars"
      className="not-prose my-5 rounded-xl border border-[var(--rule)] bg-[var(--paper)] p-3"
    >
      {keys.length > 1 && <KeySwitch keys={keys} current={key} naming={naming} onPick={setKey} />}
      <div role="list" className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {degrees.map((degree, index) => (
          <div
            role="listitem"
            key={index}
            aria-label={t('blockBarsBar', { number: index + 1 })}
            className={cn(
              'flex min-h-[68px] flex-col justify-between rounded-lg border px-2 py-1.5 sm:px-3 sm:py-2',
              TONE[degree] ?? QUIET
            )}
          >
            <span className="font-mono text-[10px] opacity-70">{index + 1}</span>
            <span className="font-serif text-xl leading-none sm:text-2xl">
              {key ? nameNotes(degreeChord(key, degree), naming) : degreeName(degree)}
            </span>
            <span className="font-mono text-[10.5px] tracking-[0.08em]">
              {key ? degreeName(degree) : ''}
            </span>
          </div>
        ))}
      </div>
    </figure>
  );
};
