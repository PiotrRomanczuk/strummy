import { getTranslations } from 'next-intl/server';

import type { ChordShape } from '@/lib/music-theory/chord-shape';

import { ChordGrid } from './ChordGrid';
import { SongChordsCardNewForYou } from './SongChordsCard.NewForYou';
import { Card, CardHeader } from './SongPrimitives';

type Props = {
  title: string;
  chordTokens: string[];
  /** A student's shapes new in this song; null hides the line (staff, feature off). */
  newShapes?: ChordShape[] | null;
};

export const SongChordsCard = async ({ title, chordTokens, newShapes = null }: Props) => {
  const t = await getTranslations('Songs');
  if (chordTokens.length === 0) {
    return (
      <Card>
        <CardHeader eyebrow={t('chordsEyebrow')} title={t('chordsTitle')} />
        <div className="px-5 pb-7 font-serif text-sm italic text-[var(--ink-4)] md:px-6">
          {t('noChordChart')}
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
