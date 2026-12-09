import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';

export const SONG_LINKS_PAGE_SIZE = 50;

const hrefFor = (page: number) =>
  page > 1 ? `/dashboard/songs/links?page=${page}` : '/dashboard/songs/links';

/** "1–50 of 62" with a way to the neighbouring pages of the queue. Nothing when one page holds it all. */
export async function SongLinkPager({ page, total }: { page: number; total: number }) {
  const t = await getTranslations('Songs');
  if (total <= SONG_LINKS_PAGE_SIZE) return null;

  const from = (page - 1) * SONG_LINKS_PAGE_SIZE + 1;
  const to = Math.min(page * SONG_LINKS_PAGE_SIZE, total);

  return (
    <nav className="flex items-center justify-between gap-3">
      <span className="font-[family-name:var(--mono)] text-[12px] text-[var(--ink-4)]">
        {t('songLinks.range', { from, to, total })}
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefFor(page - 1)}>{t('songLinks.prev')}</Link>
          </Button>
        )}
        {to < total && (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefFor(page + 1)}>{t('songLinks.next')}</Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
