'use client';

import { useState } from 'react';

import type { SongRequestWithStudent } from '@/schemas/SongRequestSchema';

import type { SongRequestOutcome } from './SongRequestActions';
import { SongRequestCard } from './SongRequestCard';
import { SongRequestEmpty } from './SongRequestStates';

/**
 * The pending queue. A decided card stays where it was (the page only lists pending requests, so it would
 * vanish on the next render): the list keeps the requests it was given and remembers each decision.
 */
export function SongRequestList({ requests }: { requests: SongRequestWithStudent[] }) {
  const [shown] = useState(requests);
  const [outcomes, setOutcomes] = useState<Record<string, SongRequestOutcome>>({});

  const decide = (id: string, outcome: SongRequestOutcome | null) =>
    setOutcomes((current) => {
      const next = { ...current };
      if (outcome) next[id] = outcome;
      else delete next[id];
      return next;
    });

  // The empty state lives here, not in the page: deciding the last request empties the server's list,
  // and the card that was just decided must stay on screen with its "Undo".
  if (shown.length === 0) return <SongRequestEmpty />;

  return (
    <div className="space-y-3">
      {shown.map((request) => (
        <SongRequestCard
          key={request.id}
          request={request}
          outcome={outcomes[request.id] ?? null}
          onOutcome={(outcome) => decide(request.id, outcome)}
        />
      ))}
    </div>
  );
}
