'use client';

import type { SongRequestWithStudent } from '@/schemas/SongRequestSchema';

import { SongRequestDetails } from './SongRequestCard.Details';
import { SongRequestActions, type SongRequestDecision } from './SongRequestActions';
import { SongRequestDecided } from './SongRequestDecided';

type Props = {
  request: SongRequestWithStudent;
  /** Set once the teacher decided; the card stays in place, greyed out, with the way back. */
  decision?: SongRequestDecision | null;
  onDecision?: (decision: SongRequestDecision | null) => void;
};

/** One request in the teacher's queue; the date follows the viewer's locale. */
export const SongRequestCard = ({ request, decision = null, onDecision }: Props) => {
  return (
    <article className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-5">
      <div
        className={`flex flex-col justify-between gap-4 sm:flex-row sm:items-start ${decision ? 'opacity-75' : ''}`}
      >
        <SongRequestDetails request={request} />
        {!decision && onDecision && (
          <SongRequestActions requestId={request.id} onDecided={onDecision} />
        )}
      </div>
      {decision && onDecision && (
        <SongRequestDecided
          request={request}
          decision={decision}
          onUndone={() => onDecision(null)}
        />
      )}
    </article>
  );
};
