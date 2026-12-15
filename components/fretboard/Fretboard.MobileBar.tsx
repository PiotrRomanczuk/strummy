'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { formatNote } from '@/lib/music-theory';

import { chordName, scaleName } from './fretboard.i18n';
import type { FretboardExplorerApi } from './useFretboardExplorer';

type BarProps = { fb: FretboardExplorerApi; isOpen: boolean; onOpen: () => void };

/** Phone header: what is on the neck, plus the button that opens the settings sheet. */
export const FretboardMobileBar = ({ fb, isOpen, onOpen }: BarProps) => {
  const t = useTranslations('Fretboard');
  // The in-app page owns the h1; the public page already has one in its hero.
  const Title = fb.variant === 'public' ? 'h2' : 'h1';
  const subtitle =
    fb.mode === 'scale'
      ? scaleName(t, fb.scaleKey)
      : fb.mode === 'chord'
        ? chordName(t, fb.chordKey)
        : t('mode.chromatic');
  return (
    <div className="-mx-4 mb-3.5 flex items-center justify-between gap-3 border-b border-[var(--rule)] bg-[var(--paper)] px-4 pt-2.5 pb-3">
      <div className="min-w-0">
        <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
          {t('mobile.eyebrow')}
        </div>
        <Title
          data-testid="fb-title"
          className="mt-0.5 font-[family-name:var(--serif)] text-[22px] leading-[1.1] font-normal tracking-[-0.02em]"
        >
          {formatNote(fb.key, fb.useFlats)}{' '}
          <em className="text-[var(--gold-2)] italic">{subtitle}</em>
        </Title>
      </div>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        data-testid="fb-controls-toggle"
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 text-[13px] whitespace-nowrap text-[var(--ink-2)]"
      >
        <SlidersHorizontal size={14} aria-hidden />
        {t('mobile.controls')}
      </button>
    </div>
  );
};

/** Phone-only "Notes" row: the active tones as tiles, root in gold. Read by screen readers. */
export const FretboardMobileNotes = ({ fb }: { fb: FretboardExplorerApi }) => {
  const t = useTranslations('Fretboard');
  if (fb.activeNotes.length === 0) return null;
  return (
    <section data-testid="fb-mobile-notes" aria-label={t('mobile.notes')}>
      <div className="mb-2 font-[family-name:var(--mono)] text-[11px] tracking-[.14em] text-[var(--ink-4)] uppercase">
        {t('mobile.notes')}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-1 p-0">
        {fb.activeNotes.map((note, i) => {
          const isRoot = note === fb.key;
          return (
            <li
              key={`${note}-${i}`}
              data-testid="fb-mobile-note"
              data-root={isRoot}
              className={
                isRoot
                  ? 'min-w-11 flex-1 rounded-md border border-[var(--gold-2)] bg-[var(--gold)] py-2.5 text-center font-[family-name:var(--serif)] text-lg text-[var(--on-accent)]'
                  : 'min-w-11 flex-1 rounded-md border border-[var(--rule)] bg-[var(--card)] py-2.5 text-center font-[family-name:var(--serif)] text-lg text-[var(--ink)]'
              }
            >
              {formatNote(note, fb.useFlats)}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
