'use client';

import type { SongRequestWithStudent } from '@/schemas/SongRequestSchema';

import { SongRequestDetails } from './SongRequestCard.Details';
import { SongRequestActions, type SongRequestOutcome } from './SongRequestActions';
import { SongRequestDecided } from './SongRequestDecided';

type Props = {
  request: SongRequestWithStudent;
  /** Set once the teacher decided; the card stays in place, greyed out, with the way back. */
  outcome?: SongRequestOutcome | null;
  onOutcome?: (outcome: SongRequestOutcome | null) => void;
};

/** One request in the teacher's queue; the date follows the viewer's locale. */
export const SongRequestCard = ({ request, outcome = null, onOutcome }: Props) => {
  return (
    <article className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-5">
      <div
        className={`flex flex-col justify-between gap-4 sm:flex-row sm:items-start ${outcome ? 'opacity-75' : ''}`}
      >
        <SongRequestDetails request={request} />
        {!outcome && onOutcome && (
          <SongRequestActions requestId={request.id} onDecided={onOutcome} />
        )}
      </div>
      {outcome && onOutcome && (
        <SongRequestDecided
          requestId={request.id}
          outcome={outcome}
          onUndone={() => onOutcome(null)}
        />
      )}
    </article>
  );
};
