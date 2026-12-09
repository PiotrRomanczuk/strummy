import '@/app/design-tokens.css';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { fetchPendingConflicts } from '@/app/actions/calendar-conflicts';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

import { ConflictList } from './ConflictList';

export default async function CalendarConflictsPage() {
  const t = await getTranslations('Calendar');
  const { user, isTeacher, isAdmin } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/calendar/conflicts');
  }
  // Sync conflicts belong to the teacher's Google Calendar; a student has none.
  if (!isTeacher && !isAdmin) {
    redirect('/dashboard/calendar');
  }

  const result = await fetchPendingConflicts();

  return (
    <div className={themeFontClass}>
      <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] md:px-8">
        <div className="mx-auto max-w-[760px] space-y-4">
          <div>
            <Link
              href="/dashboard/calendar"
              className="text-[13px] font-medium text-[var(--gold-ink)] no-underline hover:underline"
            >
              {t('conflictsBack')}
            </Link>
            <h1 className="mb-1.5 mt-2 font-[family-name:var(--serif)] text-[32px] font-normal italic tracking-[-0.02em] md:text-[40px]">
              {t('conflictsPageTitle')}
            </h1>
            <p className="m-0 text-[13px] text-[var(--ink-3)]">{t('conflictsPageSubtitle')}</p>
          </div>

          {!result.success && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-4 py-3 text-[13px] text-[var(--ink)]"
            >
              <span>{t('conflictsLoadFailed')}</span>
              <Link
                href="/dashboard/calendar/conflicts"
                className="shrink-0 font-medium text-[var(--gold-ink)] no-underline hover:underline"
              >
                {t('conflictsRetry')}
              </Link>
            </div>
          )}

          {result.success && <ConflictList conflicts={result.conflicts} />}
        </div>
      </div>
    </div>
  );
}
