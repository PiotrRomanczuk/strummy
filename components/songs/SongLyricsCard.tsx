import { getTranslations } from 'next-intl/server';

import { Card, CardHeader } from './SongPrimitives';

type Props = { lyrics: string | null | undefined };

/** A `[Section]` header line, e.g. `[Verse 1]` or `[Chorus]`. */
const isSectionHeader = (line: string): boolean => /^\s*\[.+\]\s*$/.test(line);

/**
 * Renders the song's `lyrics_with_chords` on the detail page. The column stores
 * plain "chords-over-lyrics" text (a chord line above each lyric line, aligned
 * by hand in a monospace font — see the create/edit form's Lyrics field), so we
 * render it verbatim in monospace with whitespace preserved: that keeps the
 * teacher's chord positioning intact without re-parsing it. `[Section]` headers
 * are lifted into gold labels to give the block a rhythm.
 *
 * Returns null when there are no lyrics on file, so lyric-less songs show no
 * empty card. Visible to teachers and students alike (mounted in the Overview
 * column of SongDetail), which is the point: lyrics teachers enter in
 * the form were previously written but never displayed anywhere.
 */
export const SongLyricsCard = async ({ lyrics }: Props) => {
  const text = lyrics?.trim();
  if (!text) return null;

  const t = await getTranslations('Songs');
  const lines = text.split('\n');

  return (
    <Card>
      <CardHeader eyebrow={t('lyricsEyebrow')} title={t('lyricsTitle')} />
      <div className="overflow-x-auto px-5 pb-6 font-mono text-[13px] leading-[1.6] md:px-6">
        {lines.map((line, i) =>
          isSectionHeader(line) ? (
            <div
              key={i}
              className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-[.08em] text-[var(--gold-2)] first:mt-0"
            >
              {line.replace(/[[\]]/g, '').trim()}
            </div>
          ) : (
            <div key={i} className="min-h-[1.6em] whitespace-pre text-[var(--ink-2)]">
              {line}
            </div>
          )
        )}
      </div>
    </Card>
  );
};
