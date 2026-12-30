import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

/** Back link, title, one-line intro and the size of the queue (plural-aware). */
export async function SongLinkHeader({
  total,
  isOwnOnly = false,
}: {
  total: number | null;
  /** A teacher's queue holds only the songs they added. */
  isOwnOnly?: boolean;
}) {
  const t = await getTranslations('Songs');

  return (
    <header>
      <Link
        href="/dashboard/songs"
        className="ui-tap -ml-1 inline-flex items-center gap-1.5 rounded-md px-1 text-[13px] text-[var(--ink-3)] hover:text-[var(--ink)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t('songLinks.back')}
      </Link>
      <h1 className="mt-1 font-[family-name:var(--serif)] text-[34px] italic leading-tight tracking-[-0.02em]">
        {t('linksTitle')}
      </h1>
      <p className="mt-1.5 max-w-2xl text-[13px] text-[var(--ink-3)]">
        {t(isOwnOnly ? 'linksIntroOwn' : 'linksIntro')}
        {total !== null && total > 0 && (
          <span className="ml-1 font-[family-name:var(--mono)] text-[var(--ink-2)]">
            {t('linksCount', { count: total })}
          </span>
        )}
      </p>
    </header>
  );
}
