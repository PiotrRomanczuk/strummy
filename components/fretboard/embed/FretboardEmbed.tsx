'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { getScaleStepFormula } from '@/lib/music-theory';

import { chordName, scaleName } from '../fretboard.i18n';
import { FretboardSVG } from '../FretboardSVG';
import { type FretboardExplorerApi, useFretboardExplorer } from '../useFretboardExplorer';
import { FretboardEmbedControls } from './FretboardEmbed.Controls';

/** "{root} · {scale}" and, for a scale, its whole/half-step formula. */
const EmbedCaption = ({ fb }: { fb: FretboardExplorerApi }) => {
  const t = useTranslations('Fretboard');
  const title =
    fb.mode === 'scale'
      ? `${fb.noteName(fb.key)} · ${scaleName(t, fb.scaleKey)}`
      : fb.mode === 'chord'
        ? `${fb.noteName(fb.key)} · ${chordName(t, fb.chordKey)}`
        : t('mode.chromatic');
  return (
    <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span className="font-serif text-base text-[var(--ink)]" data-testid="fb-embed-title">
        {title}
      </span>
      {fb.mode === 'scale' && (
        <span className="font-mono text-[11px] text-[var(--ink-4)]">
          {getScaleStepFormula(fb.scaleKey)}
        </span>
      )}
    </figcaption>
  );
};

/**
 * A playable board inside a page (a theory chapter): the view fixed by the
 * chapter's query, with sound, the interval switch and a way on to the full
 * explorer. It never touches the page's URL.
 */
export const FretboardEmbed = ({ query }: { query: string }) => {
  const t = useTranslations('Fretboard');
  const fb = useFretboardExplorer('dashboard', query);

  return (
    <figure
      data-testid="fb-embed"
      data-query={query}
      className="not-prose my-5 rounded-xl border border-[var(--rule)] bg-[var(--card)] p-3"
    >
      <EmbedCaption fb={fb} />
      <div className="ui-fb-scroll">
        <FretboardSVG
          board={fb.board}
          mode={fb.mode}
          showIntervals={fb.showIntervals}
          hideNonScale={fb.hideNonScale}
          highlightRoot={fb.highlightRoot}
          style={fb.style}
          cagedZones={fb.cagedZones}
          focusCells={fb.focusCells}
          playingCell={fb.playback.playingCell}
          selectedCell={fb.selected}
          onSelect={fb.selectCell}
        />
      </div>
      <FretboardEmbedControls fb={fb}>
        <Link
          href={`${fb.links.base}${fb.query}`}
          data-testid="fb-embed-open"
          className="ml-auto text-[13px] text-gold-ink underline underline-offset-2"
        >
          {t('embed.open')}
        </Link>
      </FretboardEmbedControls>
    </figure>
  );
};
