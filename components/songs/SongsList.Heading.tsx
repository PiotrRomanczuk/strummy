import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { SongRequestButton } from './requests/SongRequestButton';

type Props = {
  total: number;
  filters: SongsListFilters;
  /** Teacher / admin: the three shortcuts of design 1a. */
  canCreate: boolean;
  /** Student: "Request a song". */
  canRequest: boolean;
};

/**
 * Design v2 1a header: eyebrow, serif title, count, and on the right two
 * quiet shortcuts plus the one primary action. The pending-requests count
 * belongs to the backend task #2865; until it lands the button has no badge.
 */
export const SongsListHeading = async ({ total, filters, canCreate, canRequest }: Props) => {
  const t = await getTranslations('Songs');
  return (
    <div className="ui-page-head mb-4">
      <div>
        <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
          {t('repertoireEyebrow')}
        </div>
        <h1 className="m-0 mt-1 font-[family-name:var(--serif)] text-[32px] font-normal tracking-[-0.02em] italic md:text-[40px]">
          {t('songsPageTitle')}
        </h1>
        <div className="mt-1.5 text-[13px] text-[var(--ink-3)]">
          {total} {total === 1 ? t('songCountSingular') : t('songCountPlural')}
          {filters.search ? t('matchingSearch', { search: filters.search }) : ''}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canCreate && (
          <>
            <Button variant="secondary" asChild className="max-md:hidden">
              <Link href="/dashboard/songs/requests">{t('listV2.requestsButton')}</Link>
            </Button>
            <Button variant="secondary" asChild className="max-md:hidden">
              <Link href="/dashboard/songs/links">{t('listV2.missingButton')}</Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard/songs/new">{t('newSongLink')}</Link>
            </Button>
          </>
        )}
        {canRequest && <SongRequestButton />}
      </div>
    </div>
  );
};
