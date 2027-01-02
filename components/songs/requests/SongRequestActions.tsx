'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { reviewSongRequest } from '@/app/actions/song-requests';
import type { SongRequestErrorCode } from '@/lib/services/song-request-review';
import { Button } from '@/components/ui/button';

export type SongRequestDecision = 'approved' | 'rejected';

/** A saved decision, with the song an approval put in the student's repertoire. */
export type SongRequestOutcome = { decision: SongRequestDecision; songId?: string };

type Props = {
  requestId: string;
  /** Called once the decision is saved, so the card can show it. */
  onDecided: (outcome: SongRequestOutcome) => void;
};

/** Reject / approve a pending request; the outcome of the save is shown under the buttons. */
export function SongRequestActions({ requestId, onDecided }: Props) {
  const t = useTranslations('Songs');
  const [error, setError] = useState<SongRequestErrorCode | null>(null);
  const [pending, setPending] = useState<SongRequestDecision | null>(null);
  const [, startTransition] = useTransition();

  const decide = (status: SongRequestDecision) => {
    setError(null);
    setPending(status);
    startTransition(async () => {
      try {
        const result = await reviewSongRequest(requestId, { status, reviewNotes: '' });
        if (result.ok) onDecided({ decision: status, songId: result.request.songId });
        else setError(result.code);
      } catch {
        setError('saveFailed');
      } finally {
        setPending(null);
      }
    });
  };

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex gap-2 max-sm:[&>button]:flex-1">
        <Button
          type="button"
          variant="outline"
          disabled={pending !== null}
          loading={pending === 'rejected'}
          onClick={() => decide('rejected')}
        >
          {pending === 'rejected' ? t('songRequests.saving') : t('reject')}
        </Button>
        <Button
          type="button"
          disabled={pending !== null}
          loading={pending === 'approved'}
          onClick={() => decide('approved')}
        >
          {pending === 'approved' ? t('songRequests.saving') : t('approve')}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-[12px] text-[var(--danger)]">
          {t(`songRequests.error.${error}`)}
        </p>
      )}
    </div>
  );
}
