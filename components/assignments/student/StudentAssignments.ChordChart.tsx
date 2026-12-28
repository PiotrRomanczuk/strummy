import { getTranslations } from 'next-intl/server';

import { ChordDiagram } from '@/components/skills/chord-quiz/ChordDiagram';
import { DesignCard, DesignCardBody, DesignCardHeader } from '@/components/shared/DesignCard';
import { parseChordsColumn } from '@/lib/music-theory/chord-parser';
import { voicingForChord } from '@/lib/music-theory/chord-voicing-lookup';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';

/** "Reference / Chord chart" — the drill's chords, else the song's, as diagrams. */
export const StudentChordChart = async ({
  chordIds,
  songChords,
}: {
  chordIds: string[];
  songChords: string | null;
}) => {
  const t = await getTranslations('Assignments');
  const fromDrill = chordIds.map((id) => CHORD_VOICINGS.find((v) => v.id === id)).filter(Boolean);
  const fromSong = parseChordsColumn(songChords)
    .map((chord) => voicingForChord(chord.raw))
    .filter((v, i, all) => v && all.findIndex((other) => other?.id === v.id) === i);
  const voicings = (fromDrill.length > 0 ? fromDrill : fromSong).slice(0, 6);
  if (voicings.length === 0) return null;
  return (
    <DesignCard>
      <DesignCardHeader
        eyebrow={t('studentReferenceEyebrow')}
        title={t('studentChordChartTitle')}
      />
      <DesignCardBody>
        <div className="grid grid-cols-3 gap-3">
          {voicings.map((v) => (
            <div key={v!.id} className="flex flex-col items-center gap-1">
              <ChordDiagram voicing={v!} size="xs" />
            </div>
          ))}
        </div>
      </DesignCardBody>
    </DesignCard>
  );
};
