'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { cardSection, eyebrow, hint } from '../song-card.styles';
import type { YouTubeClock } from './useYouTubeClock';

// The YouTube element only exists in the browser.
const ReactPlayer = dynamic(() => import('react-player'), { ssr: false });

type Props = {
  youtubeId: string | null;
  status: YouTubeClock['status'];
  isPlaying: boolean;
  rate: number;
  events: YouTubeClock['playerEvents'];
  /** Callback ref for the player element (the clock listens to it). */
  attach: YouTubeClock['attachPlayer'];
  /** "Try again" after the player did not load. */
  onRetry: () => void;
  /** "Play with the backing" when the recording cannot play here. */
  onPlayBacking: () => void;
  isBackingPlaying: boolean;
};

/**
 * The analysed recording, embedded from YouTube — the only sound of the card and its clock. The privacy-enhanced
 * domain sets no cookies until the viewer plays. A video its owner keeps off other sites, or a player that does not
 * load, shows a way to YouTube.
 */
export const SongCardPlayer = (props: Props) => {
  const { youtubeId, status, isPlaying, rate, events, attach } = props;
  const { onRetry, onPlayBacking, isBackingPlaying } = props;
  const t = useTranslations('SongCard');
  const watchUrl = youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : null;

  if (!youtubeId || status === 'unavailable' || status === 'failed') {
    const reason = !youtubeId ? 'none' : status === 'failed' ? 'failed' : 'blocked';
    return (
      <section aria-label={t('playerTitle')} className={cardSection}>
        <div
          data-testid="song-card-player-unavailable"
          data-reason={reason}
          className="grid aspect-video content-center justify-items-start gap-2.5 rounded-[10px] border border-dashed border-[var(--rule)] bg-[var(--paper)] px-6 py-5"
        >
          <span className={eyebrow}>{t('unavailableEyebrow')}</span>
          <p className="font-serif text-[22px] leading-tight text-[var(--ink)]">
            {t(
              { none: 'noRecordingTitle', failed: 'failedTitle', blocked: 'unavailableTitle' }[
                reason
              ]
            )}
          </p>
          <p className={`${hint} max-w-[46ch]`}>{t('unavailableBody')}</p>
          <div className="flex flex-wrap gap-2">
            {reason === 'failed' && (
              <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
                {t('retryPlayer')}
              </Button>
            )}
            {reason === 'blocked' && !isBackingPlaying && (
              <Button type="button" size="sm" variant="secondary" onClick={onPlayBacking}>
                {t('playBacking')}
              </Button>
            )}
            {watchUrl && (
              <Button asChild size="sm" variant="ghost">
                <a href={watchUrl} target="_blank" rel="noopener noreferrer">
                  {t('openOnYouTube')}
                </a>
              </Button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={t('playerTitle')}
      className={`${cardSection} max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none`}
    >
      <div className="relative aspect-video overflow-hidden rounded-[10px] bg-black">
        <ReactPlayer
          ref={attach}
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
          playing={isPlaying}
          playbackRate={rate}
          controls
          width="100%"
          height="100%"
          className="absolute inset-0"
          {...events}
        />
      </div>
    </section>
  );
};
