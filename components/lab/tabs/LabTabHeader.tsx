import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import type { TabRow } from '@/lib/private-data/tabs.types';

import { LAB_PATH } from '../lab.helpers';

/** Back link, title, artist and the file download — pinned above the bottom bar on a phone. */
export async function LabTabHeader({ tab, fileUrl }: { tab: TabRow; fileUrl: string }) {
  const t = await getTranslations('Lab.tabs');
  return (
    <header className="space-y-2">
      <Link
        href={`${LAB_PATH}/tabs`}
        className="inline-flex text-sm text-muted-foreground underline-offset-2 hover:underline max-md:min-h-11 max-md:items-center"
      >
        ← {t('back')}
      </Link>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{tab.title || '—'}</h1>
          <p className="text-muted-foreground">{tab.artist}</p>
        </div>
        <Button
          asChild
          variant="outline"
          className="max-md:fixed max-md:inset-x-4 max-md:bottom-20 max-md:z-40 max-md:bg-background max-md:shadow-lg md:shrink-0"
        >
          <a href={fileUrl} download={tab.path.split('/').pop()}>
            {t('download')}
          </a>
        </Button>
      </div>
    </header>
  );
}
