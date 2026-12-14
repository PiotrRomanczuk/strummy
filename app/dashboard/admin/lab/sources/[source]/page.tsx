import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { firstParam, LAB_PATH, pageParam } from '@/components/lab/lab.helpers';
import { LabLocalBadge } from '@/components/lab/LabHeader';
import { LabNav } from '@/components/lab/LabNav';
import { LabPagination } from '@/components/lab/LabPagination';
import { LabSearchForm } from '@/components/lab/LabSearchForm';
import { LabSourceTable } from '@/components/lab/LabSourceTable';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { requireLabAdmin } from '@/lib/private-data/access';
import { getSource } from '@/lib/private-data/manifest';
import { readSourcePage } from '@/lib/private-data/source-rows';

export async function generateMetadata() {
  const t = await getTranslations('Lab.meta');
  return { title: t('source') };
}

type PageProps = {
  params: Promise<{ source: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** One source of the hub as a searchable, paged table of its raw rows. */
export default async function LabSourcePage({ params, searchParams }: PageProps) {
  const [{ source: sourceId }, query] = await Promise.all([params, searchParams]);
  const basePath = `${LAB_PATH}/sources/${encodeURIComponent(sourceId)}`;
  await requireLabAdmin(basePath);
  const source = getSource(sourceId);
  if (!source) notFound();

  const q = firstParam(query.q);
  // Declared on its own line so the locale-usage check reads its namespace.
  const t = await getTranslations('Lab');
  const result = await readSourcePage(source, { q, page: pageParam(query.page) });

  return (
    <div className="container mx-auto space-y-6 px-4 py-8">
      <header className="space-y-2">
        <Link
          href={LAB_PATH}
          className="text-sm text-muted-foreground underline-offset-2 hover:underline"
        >
          ← {t('allSources')}
        </Link>
        <ListPageHeader
          title={source.label}
          subtitle={source.description}
          extraActions={
            <>
              <Badge variant="outline">{source.license}</Badge>
              <LabLocalBadge label={t('localOnly')} />
            </>
          }
        />
        <p className="break-all font-mono text-xs text-muted-foreground">
          {t('file')}: {source.path}
        </p>
      </header>
      <LabNav active="sources" />
      <LabSearchForm action={basePath} q={q} />
      <LabPagination
        basePath={basePath}
        params={{ q }}
        page={result.page}
        pageSize={result.pageSize}
        total={result.total}
      />
      <LabSourceTable result={result} sourceLabel={source.label} />
    </div>
  );
}
