import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { Fretboard } from '@/components/fretboard/Fretboard';
import { FretboardSkeleton } from '@/components/fretboard/Fretboard.Skeleton';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

export default async function FretboardPage() {
  const { user } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/fretboard');

  const t = await getTranslations('Fretboard');

  return (
    <div className={themeFontClass}>
      <Suspense fallback={<FretboardSkeleton label={t('loading')} />}>
        <Fretboard />
      </Suspense>
    </div>
  );
}
