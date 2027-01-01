'use client';

import { useTranslations } from 'next-intl';

import type { SongCard } from '@/lib/music-theory/song-card';
import {
  chordAt,
  chordsOfBars,
  nextChord,
  type CardPosition,
} from '@/lib/music-theory/song-card-clock';

import { chordLabel, partNameKey, shownBars } from './song-card.helpers';
import { cardSection, eyebrow } from './song-card.styles';
import { SongCardNowShapes } from './now/SongCardView.Now.Shapes';

type Props = {
  card: SongCard;
  position: CardPosition;
  /** The teacher's corrections, a chord per bar. */
  edits?: Readonly<Record<number, string>>;
  /** The part's chords are not approved yet: a student sees them greyed. */
  isUnsure?: boolean;
};

/** What sounds now: the chord in large, the next one and how far away it is, the shapes of the part's chords. */
export const SongCardNow = ({ card, position, edits = {}, isUnsure = false }: Props) => {
  const t = useTranslations('SongCard');
  const ts = useTranslations('Songs');
  const part = card.parts[position.part];
  const name = part ? partNameKey(part) : null;
  const where = part
    ? `${name?.key ? ts(name.key) : part.label}${name?.ordinal ? ` ${name.ordinal}` : ''}`
    : t('nowBar', { n: position.bar + 1 });
  const current = chordAt(card, position.bar, position.half, edits);
  const next = nextChord(card, position.bar, position.half, edits);
  const [from, to] = shownBars(card, position);
  const shapes = chordsOfBars(card, from, to, edits);

  return (
    <section aria-label={t('nowTitle')} className={cardSection}>
      <span className={eyebrow}>{t('now', { where })}</span>
      <div className="flex flex-wrap items-end gap-6 max-md:justify-between max-md:gap-3">
        <span
          aria-live="polite"
          className={`font-serif text-[clamp(84px,10vw,128px)] max-md:text-[72px] font-normal leading-[0.8] tracking-[-0.04em] ${isUnsure ? 'text-[var(--ink-4)]' : 'text-[var(--ink)]'}`}
        >
          {chordLabel(current)}
        </span>
        <span className="grid gap-1 border-l border-[var(--rule)] pb-1.5 pl-4 max-md:border-l-0 max-md:pl-0 max-md:text-right">
          <span className={eyebrow}>{next ? t('next', { bars: next.inBars }) : t('nextNone')}</span>
          <span className="font-serif text-4xl leading-none text-[var(--ink-3)]">
            {next ? next.chord : '—'}
          </span>
        </span>
      </div>
      <SongCardNowShapes chords={shapes} current={current} />
    </section>
  );
};
