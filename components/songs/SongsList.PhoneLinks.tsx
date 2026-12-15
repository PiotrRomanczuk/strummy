import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

/** Phone-only text links to the two staff pages that the header buttons cover from `md` up. */
export const SongsListPhoneLinks = async () => {
  const t = await getTranslations('Songs');
  return (
    <p className="mt-3 mb-0 text-[12.5px] md:hidden">
      <Link href="/dashboard/songs/requests" className="text-[var(--gold-2)]">
        {t('listV2.requestsButton')}
      </Link>
      <span className="text-[var(--ink-4)]"> · </span>
      <Link href="/dashboard/songs/links" className="text-[var(--gold-2)]">
        {t('listV2.missingButton')}
      </Link>
    </p>
  );
};
