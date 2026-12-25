'use client';

import { useTranslations } from 'next-intl';

import { levelLabel } from '@/components/shared/level-label.helpers';

type Props = {
  title: string;
  author: string;
  level: string;
  keyName: string;
  capoFret: number | null;
  tempo: number | null;
  chords: string[];
  coverImageUrl?: string | null;
};

const initialsFor = (title: string): string =>
  title
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || '—';

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0 rounded-lg bg-[var(--rule-2)] px-2.5 py-2">
    <div className="text-xs text-muted-foreground">{label}</div>
    <div className="truncate text-[13px] font-semibold" title={value}>
      {value}
    </div>
  </div>
);

/** Design v2 preview: cover, italic title, "— artist", four facts and the chord chips. */
export const SongFormPreview = ({
  title,
  author,
  level,
  keyName,
  capoFret,
  tempo,
  chords,
  coverImageUrl,
}: Props) => {
  const t = useTranslations('Songs');
  const heading = title || t('formPreviewNewSongFallback');
  const cover = 'mb-3 h-[130px] w-full rounded-[10px]';

  return (
    <>
      {coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- 3rd-party Spotify cover art preview
        <img src={coverImageUrl} alt="" className={`${cover} object-cover`} />
      ) : (
        <div
          className={`${cover} grid place-items-center bg-gradient-to-br from-[var(--danger)] to-[var(--gold)] font-serif text-4xl text-white`}
        >
          {initialsFor(heading)}
        </div>
      )}
      <div className="font-serif text-xl leading-tight font-medium tracking-[-0.01em] italic">
        {heading}
      </div>
      <div className="mt-1 text-[13px] text-muted-foreground">— {author || '…'}</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label={t('metaKey')} value={keyName || '—'} />
        <Stat
          label={t('metaCapo')}
          value={capoFret ? t('formPreviewCapoFret', { fret: capoFret }) : '—'}
        />
        <Stat label={t('metaTempo')} value={tempo ? String(tempo) : '—'} />
        <Stat label={t('colLevel')} value={levelLabel(level, t) || '—'} />
      </div>
      {chords.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {chords.map((c) => (
            <span
              key={c}
              className="rounded bg-[var(--rule-2)] px-1.5 py-0.5 font-mono text-[11px] font-medium"
            >
              {c}
            </span>
          ))}
        </div>
      )}
    </>
  );
};
