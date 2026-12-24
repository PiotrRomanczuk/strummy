'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { voicingForChord } from '@/lib/music-theory/chord-voicing-lookup';
import { ChordDiagram } from '@/components/skills/chord-quiz/ChordDiagram';

type Props = {
  /** The chords of the shown part, without repeats. */
  chords: string[];
  current: string;
};

const ShapeItem = ({ chord, isCurrent }: { chord: string; isCurrent: boolean }) => {
  const t = useTranslations('SongCard');
  const voicing = voicingForChord(chord);
  return (
    <li
      aria-current={isCurrent ? 'true' : undefined}
      className={`flex flex-col items-center gap-1 rounded-[10px] border p-1.5 ${
        isCurrent ? 'border-[var(--gold)] bg-[var(--gold-tint)]' : 'border-transparent'
      }`}
    >
      {voicing ? (
        <>
          {/* A folded chord ("Em7/D" drawn as Em7) keeps its written name above the shape's. */}
          {voicing.name !== chord && (
            <span className="font-serif text-lg font-semibold">{chord}</span>
          )}
          <ChordDiagram voicing={voicing} size="sm" />
        </>
      ) : (
        <>
          <span className="font-serif text-lg font-semibold">{chord}</span>
          <span className="text-[11px] text-[var(--ink-4)]">{t('noShape')}</span>
        </>
      )}
    </li>
  );
};

/**
 * The shapes of the part's chords. On a phone they sit behind a button, so the chord that sounds and the chart
 * stay on the first screen; from `md` up the list is always open.
 */
export const SongCardNowShapes = ({ chords, current }: Props) => {
  const t = useTranslations('SongCard');
  const [isOpen, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="md:hidden"
        aria-expanded={isOpen}
        onClick={() => setOpen((open) => !open)}
      >
        {t(isOpen ? 'hideShapes' : 'showShapes')}
      </Button>
      <ul
        aria-label={t('shapes')}
        className={`${isOpen ? 'grid' : 'max-md:hidden'} grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2 md:grid`}
      >
        {chords.map((chord) => (
          <ShapeItem key={chord} chord={chord} isCurrent={chord === current} />
        ))}
      </ul>
    </>
  );
};
