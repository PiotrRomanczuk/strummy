import { getTranslations } from 'next-intl/server';

import type { CardCapo } from '@/schemas/SongCardSchema';

import { studentCapoNote } from './song-card-capo.helpers';

type Props = {
  /** The analysis' capo advice, as the student's card carries it. */
  capo: CardCapo | null;
  /** The hand-entered capo the song page shows (`songs.capo_fret`). */
  songFret: number | null;
};

/** The student's capo line (#2421): the fret and the shapes, and which capo the card assumes when they differ. */
export const SongCardCapo = async ({ capo, songFret }: Props) => {
  const note = studentCapoNote(capo, songFret);
  if (!note) return null;
  const t = await getTranslations('SongCard');

  return (
    <div
      data-testid="song-card-capo"
      className="flex flex-col gap-1 rounded-md border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3 py-2 text-[13px] text-[var(--ink-2)]"
    >
      {note.kind === 'analysis' ? (
        <>
          <p>
            {t('capoStudent', {
              fret: note.fret,
              shapes: note.shapes.join(', '),
              chords: note.chords.join(', '),
            })}
          </p>
          {note.songFret !== null && (
            <p className="text-[var(--ink-3)]">
              {t('capoDiffers', { songFret: note.songFret, fret: note.fret })}
            </p>
          )}
        </>
      ) : (
        <p>{t('capoSongOnly', { songFret: note.songFret })}</p>
      )}
    </div>
  );
};
