'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';

/** The queue could not be read: say so and let the teacher try again without leaving the page. */
export function SongLinkLoadError() {
  const t = useTranslations('Songs');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="space-y-3">
      <FormAlert type="error" message={t('linksLoadFailed')} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        loading={isPending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {t('songLinks.retry')}
      </Button>
    </div>
  );
}

/** Every song has a recording: nothing to do, one way back. */
export function SongLinkAllLinked({ isOwnOnly = false }: { isOwnOnly?: boolean }) {
  const t = useTranslations('Songs');

  return (
    <div className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)]">
      <EmptyState title={t(isOwnOnly ? 'linksEmptyOwn' : 'linksEmpty')} />
      <div className="flex justify-center pb-8">
        <Button asChild variant="outline">
          <Link href="/dashboard/songs">{t('songLinks.back')}</Link>
        </Button>
      </div>
    </div>
  );
}
