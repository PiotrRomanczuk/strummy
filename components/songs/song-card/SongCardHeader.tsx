import Link from 'next/link';
import type { ReactNode } from 'react';
import { getFormatter, getTranslations } from 'next-intl/server';

import type { SongCard } from '@/lib/music-theory/song-card';

import { SongTempoValue } from '../SongTempoValue';
import { formatClock } from './song-card.helpers';

type Props = {
  songId: string;
  title: string;
  author: string | null;
  card: SongCard | null;
  /** The teacher sees the analysis' capo advice. */
  showCapoHint?: boolean;
};

const factLabel = 'font-mono text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]';
const factValue = 'mt-0.5 font-mono text-sm text-[var(--ink-2)]';

/** The card's title block: way back to the song, the analysis it is drawn from, and the song's facts. */
export const SongCardHeader = async ({
  songId,
  title,
  author,
  card,
  showCapoHint = false,
}: Props) => {
  const t = await getTranslations('SongCard');
  const ts = await getTranslations('Songs');
  const format = await getFormatter();
  type Fact = { label: string; value: ReactNode };
  const facts = card
    ? (
        [
          card.key && {
            label: t('factKey'),
            value: ts(card.key.isMinor ? 'mapKeyMinor' : 'mapKeyMajor', { tonic: card.key.tonic }),
          },
          { label: t('factTempo'), value: <SongTempoValue tempo={card.tempo} /> },
          { label: t('factMetre'), value: `${card.beatsPerBar}/4` },
          { label: t('factLength'), value: formatClock(card.duration) },
          card.parts.length > 0 && { label: t('factParts'), value: String(card.parts.length) },
        ] as (Fact | false | null)[]
      ).filter((fact): fact is Fact => Boolean(fact))
    : [];

  return (
    <header className="flex flex-col gap-2 max-md:gap-1">
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs max-md:flex-nowrap text-[var(--ink-4)]">
        <Link href={`/dashboard/songs/${songId}`} className="hover:text-[var(--ink)]">
          {t('backToSong')}
        </Link>
        {card?.analysedOn && (
          <span className="ml-auto rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-2.5 py-1 text-[11px] uppercase tracking-[.08em] max-md:px-2 max-md:text-[10px] max-md:tracking-normal text-[var(--gold-2)]">
            {t('source', {
              date: format.dateTime(new Date(card.analysedOn), { dateStyle: 'medium' }),
            })}
          </span>
        )}
      </div>
      <h1 className="font-serif text-[clamp(30px,5.4vw,60px)] font-normal italic leading-[0.98] tracking-[-0.03em] text-[var(--ink)]">
        {title}
      </h1>
      {author && (
        <p className="font-serif text-lg text-[var(--ink-3)] max-md:text-base">{author}</p>
      )}
      {showCapoHint && card?.capo && (
        <p className="text-[13px] text-[var(--gold-2)]">
          {t('capoHint', {
            fret: card.capo.fret,
            shapes: Object.values(card.capo.shapes).join(' · '),
            chords: Object.keys(card.capo.shapes).join(' · '),
          })}
        </p>
      )}
      {facts.length > 0 && (
        <dl className="mt-1 flex flex-wrap gap-x-6 gap-y-2 max-md:gap-x-4 max-md:gap-y-1">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className={factLabel}>{fact.label}</dt>
              <dd className={factValue}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
};
