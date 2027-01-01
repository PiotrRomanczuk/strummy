import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';

/** Repertoire + practice/notes panels inside the feature-01 student-profile shot. */
const REPERTOIRE = [
  { title: 'Blackbird', author: 'The Beatles', status: 'Started', tone: 'text-[var(--gold-2)]', key: 'G' }, // prettier-ignore
  { title: 'Landslide', author: 'Fleetwood Mac', status: 'Remembered', tone: 'text-[var(--gold-2)]', key: 'C' }, // prettier-ignore
  { title: 'Classical Gas', author: 'Mason Williams', status: 'ToLearn', tone: 'text-[var(--ink-4)]', key: 'Am' }, // prettier-ignore
  { title: 'Dust in the Wind', author: 'Kansas', status: 'Mastered', tone: 'text-[var(--success)]', key: 'C' }, // prettier-ignore
] as const;

// Last 14 days; heights are the bar values as a share of the tallest (44).
const PRACTICE_BARS = [
  'h-[41%]', 'h-[55%]', 'h-[27%]', 'h-[68%]', 'h-1/2', 'h-[82%]', 'h-[64%]',
  'h-[91%]', 'h-[77%]', 'h-[59%]', 'h-[73%]', 'h-[86%]', 'h-full', 'h-[91%]',
]; // prettier-ignore

// The bars rise left to right once the row is on screen.
const BAR_DELAY = [
  'delay-[0ms]', 'delay-[50ms]', 'delay-[100ms]', 'delay-[150ms]', 'delay-[200ms]',
  'delay-[250ms]', 'delay-[300ms]', 'delay-[350ms]', 'delay-[400ms]', 'delay-[450ms]',
  'delay-[500ms]', 'delay-[550ms]', 'delay-[600ms]', 'delay-[650ms]',
]; // prettier-ignore
const BAR_MOTION =
  'origin-bottom scale-y-0 transition-transform duration-700 ease-out motion-reduce:delay-0 group-data-[inview=true]/inview:scale-y-100';

// "Blackbird" moves one step along the status path while you watch.
const SWAP = '[grid-area:1/1] transition-opacity duration-500 delay-[1800ms] motion-reduce:delay-0';

const StatusSwap = ({ from, to }: { from: string; to: string }) => (
  <>
    <span className={cn(SWAP, 'group-data-[inview=true]/inview:opacity-0')}>{from}</span>
    <span aria-hidden className={cn(SWAP, 'opacity-0 group-data-[inview=true]/inview:opacity-100')}>
      {to}
    </span>
  </>
);

const Panel = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] px-3.5 py-3">
    <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[.14em] text-[var(--ink-4)]">
      {label}
    </div>
    {children}
  </div>
);

export const FeatureShotPanels = async () => {
  const t = await getTranslations('Landing.featureShotPanels');

  return (
    <div className="grid gap-2.5 sm:grid-cols-[1.3fr_1fr]">
      <Panel label={t('repertoireLabel')}>
        {REPERTOIRE.map((song, i) => (
          <div
            key={song.title}
            className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-[var(--rule)] py-1.5 text-[11px]"
          >
            <span className="font-[family-name:var(--mono)] text-[var(--gold-2)]">{song.key}</span>
            <div>
              <div className="font-[family-name:var(--serif)] text-xs italic">{song.title}</div>
              <div className="text-[var(--ink-4)]">{song.author}</div>
            </div>
            <span className={cn('grid justify-items-end font-medium', song.tone)}>
              {i === 0 ? (
                <StatusSwap from={t(`status${song.status}`)} to={t('statusRemembered')} />
              ) : (
                t(`status${song.status}`)
              )}
            </span>
          </div>
        ))}
      </Panel>
      <div className="flex flex-col gap-2.5">
        <Panel label={t('practiceLabel')}>
          <div className="flex h-10 items-end gap-[3px]" aria-hidden>
            {PRACTICE_BARS.map((height, i) => (
              <div
                key={i}
                className={cn('flex-1 rounded-sm', height, BAR_MOTION, BAR_DELAY[i], i >= 12 ? 'bg-[var(--gold)]' : 'bg-[var(--ink-5)]')} // prettier-ignore
              />
            ))}
          </div>
        </Panel>
        <Panel label={t('lessonNotesLabel')}>
          <em className="font-[family-name:var(--serif)] text-xs leading-normal text-[var(--ink-2)]">
            {t('lessonNoteQuote')}
          </em>
        </Panel>
      </div>
    </div>
  );
};
