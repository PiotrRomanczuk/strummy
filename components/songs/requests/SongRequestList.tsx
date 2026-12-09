'use client';

import { useState } from 'react';

import type { SongRequestWithStudent } from '@/schemas/SongRequestSchema';

import type { SongRequestDecision } from './SongRequestActions';
import { SongRequestCard } from './SongRequestCard';

/**
 * The pending queue. A decided card stays where it was (the page only lists pending requests, so it would
 * vanish on the next render): the list keeps the requests it was given and remembers each decision.
 */
export function SongRequestList({ requests }: { requests: SongRequestWithStudent[] }) {
  const [shown] = useState(requests);
  const [decisions, setDecisions] = useState<Record<string, SongRequestDecision>>({});

  const decide = (id: string, decision: SongRequestDecision | null) =>
    setDecisions((current) => {
      const next = { ...current };
      if (decision) next[id] = decision;
      else delete next[id];
      return next;
    });

  return (
    <div className="space-y-3">
      {shown.map((request) => (
        <SongRequestCard
          key={request.id}
          request={request}
          decision={decisions[request.id] ?? null}
          onDecision={(decision) => decide(request.id, decision)}
        />
      ))}
    </div>
  );
}
