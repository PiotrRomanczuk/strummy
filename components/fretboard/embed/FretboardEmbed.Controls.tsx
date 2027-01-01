'use client';

import type { ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import type { FretboardExplorerApi } from '../useFretboardExplorer';

const chip =
  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const chipState = (isOn: boolean) =>
  isOn
    ? 'border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[var(--gold-2)]'
    : 'border-[var(--rule)] bg-transparent text-[var(--ink-2)] hover:bg-[var(--rule-2)]';

/** Under an embedded board: play the position, switch to intervals, then `children` (the way out). */
export const FretboardEmbedControls = ({
  fb,
  children,
}: {
  fb: FretboardExplorerApi;
  children: ReactNode;
}) => {
  const t = useTranslations('Fretboard');
  const { playing, togglePlay } = fb.playback;
  const canPlay = fb.mode !== 'off' && fb.activeNotes.length > 0;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-testid="fb-embed-play"
        aria-pressed={playing}
        disabled={!canPlay}
        onClick={togglePlay}
        className={cn(chip, chipState(playing))}
      >
        {playing ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
        {playing ? t('playback.stop') : t('playback.play')}
      </button>
      {fb.mode !== 'off' && (
        <button
          type="button"
          data-testid="fb-embed-intervals"
          aria-pressed={fb.showIntervals}
          onClick={() => fb.setShowIntervals(!fb.showIntervals)}
          className={cn(chip, chipState(fb.showIntervals))}
        >
          {t('display.intervals')}
        </button>
      )}
      {children}
    </div>
  );
};
