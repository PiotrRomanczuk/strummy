'use client';

import { ChordDiagram } from '@/components/skills/chord-quiz/ChordDiagram';

import type { DiagramVoicing } from './chapter-blocks.helpers';

/** Chord shapes side by side, so the reader sees what one finger changes. */
export const ChordBlock = ({ voicings }: { voicings: DiagramVoicing[] }) => (
  <figure
    data-testid="theory-chords"
    className="not-prose my-5 flex flex-wrap items-start gap-x-6 gap-y-4 rounded-xl border border-[var(--rule)] bg-[var(--card)] p-4"
  >
    {voicings.map((voicing, index) => (
      <ChordDiagram key={`${voicing.name}-${index}`} voicing={voicing} size="sm" tokens="strummy" />
    ))}
  </figure>
);
