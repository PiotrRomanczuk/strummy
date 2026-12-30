import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';

import type { ChordShape } from '@/lib/music-theory/chord-shape';

import { ChordGrid } from './ChordGrid';
import { SongChordsCardNewForYou } from './SongChordsCard.NewForYou';
import { Card, CardHeader } from './SongPrimitives';

export type ChordsEmptyFor = 'editor' | 'reader' | 'student' | 'other';

type Props = {
  songId: string;
  title: string;
  chordTokens: string[];
  /** A student's shapes new in this song; null hides the line (staff, feature off). */
  newShapes?: ChordShape[] | null;
  /** Who is looking, for the empty state: the song's teacher can add chords, another teacher cannot, a student waits for the teacher. */
  emptyFor?: ChordsEmptyFor;
};

const EMPTY_KEY: Record<ChordsEmptyFor, string> = {
  editor: 'emptyChordsEditor',
  reader: 'emptyChordsEditor',
  student: 'emptyChordsStudent',
  other: 'emptyChordsOther',
};

export const SongChordsCard = async ({
  songId,
  title,
  chordTokens,
  newShapes = null,
  emptyFor = 'editor',
}: Props) => {
  const [t, d] = await Promise.all([getTranslations('Songs'), getTranslations('Songs.detailPage')]);
  if (chordTokens.length === 0) {
    return (
      <Card>
        <CardHeader eyebrow={t('chordsEyebrow')} title={t('chordsTitle')} />
        <div className="flex flex-col items-start gap-3 px-5 pb-6 md:px-6">
          <p className="m-0 font-serif text-sm italic text-[var(--ink-4)]">
            {d(EMPTY_KEY[emptyFor])}
          </p>
          {emptyFor === 'editor' && (
            <Button asChild variant="secondary" size="sm">
              <Link href={`/dashboard/songs/${songId}/edit`}>{t('editSongLink')}</Link>
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        eyebrow={t('chordsEyebrow')}
        title={
          <>
            {t('chordsInTitlePrefix')} <em className="font-serif italic">{title}</em>
          </>
        }
      />
      {newShapes && <SongChordsCardNewForYou shapes={newShapes} />}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-3.5 px-5 pb-[22px] md:px-6">
        {chordTokens.map((c) => (
          <div
            key={c}
            className="flex flex-col items-center gap-1.5 rounded-[10px] border border-[var(--rule)] bg-[var(--paper)] px-1 py-2.5"
          >
            <div className="font-serif text-[15px] font-medium">{c}</div>
            <ChordGrid name={c} size={56} />
          </div>
        ))}
      </div>
    </Card>
  );
};
