'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { undoSongRequestReview } from '@/app/actions/song-requests';
import { Button } from '@/components/ui/button';
import type { SongRequestErrorCode } from '@/lib/services/song-request-review';
import type { SongRequestWithStudent } from '@/schemas/SongRequestSchema';

import type { SongRequestDecision } from './SongRequestActions';

const badgeClass = {
  approved:
    'border-[color-mix(in_srgb,var(--success)_25%,var(--card))] bg-[color-mix(in_srgb,var(--success)_12%,var(--card))] text-[var(--success)]',
  rejected:
    'border-[color-mix(in_srgb,var(--danger)_25%,var(--card))] bg-[color-mix(in_srgb,var(--danger)_12%,var(--card))] text-[var(--danger)]',
} as const;

/** Where "Add this song" leads: the new-song form, with what the student asked for in the query. */
export const addSongHref = (request: SongRequestWithStudent): string => {
  const params = new URLSearchParams({ title: request.title });
  if (request.artist) params.set('author', request.artist);
  if (request.url) params.set('url', request.url);
  return `/dashboard/songs/new?${params.toString()}`;
};

type Props = {
  request: SongRequestWithStudent;
  decision: SongRequestDecision;
  /** The decision was taken back: the request is pending again. */
  onUndone: () => void;
};

/** The footer of a decided card: the verdict, a way back, and for an approval the reminder to add the song. */
export function SongRequestDecided({ request, decision, onUndone }: Props) {
  const t = useTranslations('Songs');
  const [error, setError] = useState<SongRequestErrorCode | null>(null);
  const [isPending, startTransition] = useTransition();

  const undo = () =>
    startTransition(async () => {
      try {
        const result = await undoSongRequestReview(request.id);
        if (result.ok) onUndone();
        else setError(result.code);
      } catch {
        setError('saveFailed');
      }
    });

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${badgeClass[decision]}`}
        >
          {t(`songRequests.${decision}`)}
        </span>
        <Button type="button" variant="ghost" size="sm" loading={isPending} onClick={undo}>
          {t('songRequests.undo')}
        </Button>
      </div>
      {decision === 'approved' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-[color-mix(in_srgb,var(--info)_30%,var(--card))] bg-[color-mix(in_srgb,var(--info)_12%,var(--card))] px-3 py-2 text-[13px] text-[var(--ink-2)]">
          <span>{t('songRequests.notInLibrary')}</span>
          <Button asChild variant="outline" size="sm">
            <Link href={addSongHref(request)}>{t('songRequests.addSong')}</Link>
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[12px] text-[var(--danger)]">
          {t(`songRequests.error.${error}`)}
        </p>
      )}
    </div>
  );
}
