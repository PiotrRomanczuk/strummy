'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { recordingEmbed } from '@/schemas/SongRecordingSchema';

import { SongRecordingDeleteButton } from './SongRecordingsCard.DeleteButton';

export type RecordingItem = { id: string; url: string; label: string; canDelete: boolean };

/**
 * One player for the YouTube recordings, starting with the first of the list, and a row per recording: "Watch" puts
 * it in the player, the site's name opens it there (also the way out when YouTube refuses to play a video here).
 */
export const SongRecordingsList = ({ recordings }: { recordings: RecordingItem[] }) => {
  const t = useTranslations('SongRecordings');
  const [chosenId, setChosenId] = useState<string | null>(null);

  const playable = recordings.flatMap((item) => {
    const embed = recordingEmbed(item.url);
    return embed ? [{ ...item, embed }] : [];
  });
  // A recording that was just deleted leaves the player to the first one.
  const playing = playable.find((item) => item.id === chosenId) ?? playable[0];

  return (
    <>
      {playing && (
        <iframe
          key={playing.id}
          src={playing.embed.src}
          title={t('playerTitle', { name: playing.label })}
          loading="lazy"
          allow="encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className={`mb-2 w-full rounded-[10px] bg-black ${
            playing.embed.isUpright ? 'mx-auto aspect-[9/16] max-w-[260px]' : 'aspect-video'
          }`}
        />
      )}
      <ul className="flex flex-col">
        {recordings.map((item) => {
          const isPlayable = playable.some(({ id }) => id === item.id);
          const isPlaying = item.id === playing?.id;
          return (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-x-2 border-b border-[var(--rule)] py-2 last:border-b-0"
            >
              <span className="min-w-[8rem] flex-1 text-sm text-[var(--ink)]">{item.label}</span>
              {isPlayable && playable.length > 1 && (
                <Button
                  type="button"
                  variant={isPlaying ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={isPlaying}
                  aria-label={t('watchNamed', { name: item.label })}
                  onClick={() => setChosenId(item.id)}
                >
                  {t('watch')}
                </Button>
              )}
              <Button asChild variant="ghost" size="sm">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('openNamed', {
                    name: item.label,
                    site: isPlayable ? 'YouTube' : 'TikTok',
                  })}
                >
                  {isPlayable ? 'YouTube' : 'TikTok'} ↗
                </a>
              </Button>
              {item.canDelete && (
                <SongRecordingDeleteButton recordingId={item.id} name={item.label} />
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
};
