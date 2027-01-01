import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { keepLang, type RawLang } from '@/i18n/keep-lang';

export async function generateMetadata() {
  const t = await getTranslations('DataQuality');
  return { title: t('badgeEyebrow') };
}

type PageProps = { searchParams: Promise<{ rule?: string; lang?: RawLang }> };

/**
 * The song data-quality report moved into the repertoire statistics (2026-11-16), where it sits beside the
 * comparison with the recordings. Old links and bookmarks land on the same report there, filter included.
 */
export default async function DataQualityPage({ searchParams }: PageProps) {
  const { rule, lang } = await searchParams;
  const query = new URLSearchParams({ view: 'quality' });
  if (rule) query.set('rule', rule);
  redirect(keepLang(`/dashboard/admin/repertoire-stats?${query.toString()}`, lang));
}
