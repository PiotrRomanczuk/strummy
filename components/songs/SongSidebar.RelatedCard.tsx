import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import type { RelatedSongRow } from '@/lib/services/song-detail-queries';

import { Card, CardHeader } from './SongPrimitives';

/** Songs of a similar level: title, author and the key as a small tag (design v2 1a). */
export const RelatedCard = async ({ related }: { related: RelatedSongRow[] }) => {
  if (related.length === 0) return null;
  const t = await getTranslations('Songs');
  return (
    <Card>
      <CardHeader eyebrow={t('similarLevelEyebrow')} title={t('relatedTitle')} />
      <div className="px-5 pb-3 md:px-6">
        {related.map((r) => (
          <Link
            key={r.id}
            href={`/dashboard/songs/${r.id}`}
            className="ui-row flex items-center gap-2.5 border-t border-[var(--rule)] py-2 text-inherit no-underline first:border-t-0 max-md:min-h-11"
          >
            <div className="min-w-0 flex-1">
              <i className="block truncate font-serif text-sm font-medium">{r.title}</i>
              {r.author && <div className="truncate text-xs text-[var(--ink-4)]">{r.author}</div>}
            </div>
            <span className="rounded-md border border-[var(--rule)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink-3)]">
              {r.songKey ?? '·'}
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
};
