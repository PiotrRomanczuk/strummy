'use client';

import { useState, type ReactNode } from 'react';
import { Ellipsis, Pause, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { formatClock } from '../song-card.helpers';
import { groupClass as group } from '../SongCardView.Tempo';

type Props = {
  time: number;
  duration: number;
  /** "Refren 1 · takt 24" */
  where: string;
  isPlaying: boolean;
  canPlay: boolean;
  onToggle: () => void;
  /** The source and tempo controls (SongCardTempo). */
  tempo: ReactNode;
  /** Null when the card has no parts to loop. */
  isLooping: boolean | null;
  onLoop: () => void;
  /** The homework link of the current settings; teacher only. */
  link: string | null;
  /** The "Save as exercise" control beside the link; teacher only. */
  exercise?: ReactNode;
};

/** Play, where the song is, the tempo, the part loop and (for the teacher) the practice link — always in reach. */
export const SongCardTransport = (props: Props) => {
  const t = useTranslations('SongCard');
  const [copied, setCopied] = useState<string | null>(null);
  const [isMoreOpen, setMoreOpen] = useState(false);
  const hasMore = props.link !== null || Boolean(props.exercise);
  const isCopied = copied !== null && copied === props.link;
  const copy = async () => {
    if (!props.link) return;
    try {
      await navigator.clipboard.writeText(new URL(props.link, window.location.origin).toString());
      setCopied(props.link);
    } catch {
      // No clipboard access (insecure origin, denied permission): the address bar holds the same settings.
      window.history.replaceState(null, '', props.link);
    }
  };

  return (
    <div
      data-testid="song-card-transport"
      className="z-40 flex flex-wrap items-center gap-x-3 gap-y-1.5 md:gap-y-2 border border-[var(--rule)] bg-[var(--card)] px-3.5 py-2 md:py-2.5 shadow-[var(--shadow-sm)] max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:rounded-t-[14px] max-md:border-b-0 md:sticky md:top-14 md:z-10 md:gap-x-4 md:rounded-[14px]"
    >
      <Button
        type="button"
        size="icon-round"
        onClick={props.onToggle}
        disabled={!props.canPlay}
        aria-label={t(props.isPlaying ? 'pause' : 'play')}
      >
        {props.isPlaying ? <Pause className="size-4" /> : <Play className="ml-0.5 size-4" />}
      </Button>
      <div className="flex min-w-0 grow flex-col md:grow-0 md:flex-row md:items-baseline md:gap-4">
        <span className="font-mono text-base text-[var(--ink)] md:text-xl">
          {formatClock(props.time)}
          <span className="text-xs text-[var(--ink-4)]">{` / ${formatClock(props.duration)}`}</span>
        </span>
        <span className="truncate text-xs text-[var(--ink-3)] md:min-w-[140px] md:text-[13px]">
          {props.where}
        </span>
      </div>
      {props.tempo}
      {props.isLooping !== null && (
        <span className={`${group} shrink-0`}>
          <Button
            type="button"
            variant="segment"
            size="segment"
            aria-pressed={props.isLooping}
            aria-label={t('loopPart')}
            onClick={props.onLoop}
          >
            <span aria-hidden="true" className="md:hidden">
              {t('loopShort')}
            </span>
            <span aria-hidden="true" className="max-md:hidden">
              {t('loopPart')}
            </span>
          </Button>
        </span>
      )}
      {hasMore && (
        <Button
          type="button"
          variant="segment"
          size="segment"
          className="md:hidden"
          aria-expanded={isMoreOpen}
          aria-label={t('moreControls')}
          onClick={() => setMoreOpen((isOpen) => !isOpen)}
        >
          <Ellipsis className="size-4" aria-hidden="true" />
        </Button>
      )}
      {hasMore && (
        <div
          className={`${isMoreOpen ? 'flex' : 'max-md:hidden'} flex-wrap items-center gap-2 max-md:order-[10000] max-md:w-full md:contents`}
        >
          {props.link && (
            <span className={`${group} md:ml-auto`}>
              <Button
                type="button"
                variant="segment"
                size="segment"
                data-active={isCopied}
                onClick={copy}
              >
                {t(isCopied ? 'linkCopied' : 'copyLink')}
              </Button>
            </span>
          )}
          {props.exercise}
        </div>
      )}
    </div>
  );
};
