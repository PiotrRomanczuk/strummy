'use client';

import Link from 'next/link';
import { Check, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

type Props = {
  /** `id` of the `<form>` the submit button belongs to. */
  formId: string;
  isPending: boolean;
};

/**
 * Header of the "Dodaj ucznia" page. Desktop (2a): breadcrumb, title, subtitle
 * and Cancel + submit on the right. Phone (2c): a "← Uczniowie" link above the
 * title, and the same submit button pinned to the bottom, above the tab bar.
 */
export const CreateStudentFormHeader = ({ formId, isPending }: Props) => {
  const t = useTranslations('Users');
  const listHref = '/dashboard/users';

  return (
    <header className="mb-5 md:mb-6">
      <nav
        aria-label="Breadcrumb"
        className="mb-3.5 hidden items-center gap-2 font-[family-name:var(--mono)] text-xs text-[var(--ink-4)] md:flex"
      >
        <Link href={listHref} className="text-inherit no-underline">
          {t('createFormCrumb')}
        </Link>
        <ChevronRight size={11} strokeWidth={1.6} aria-hidden="true" />
        <span className="text-[var(--ink-2)]">{t('createFormCrumbCurrent')}</span>
      </nav>
      <Link
        href={listHref}
        className="mb-2 inline-flex min-h-11 items-center text-xs uppercase tracking-[.14em] text-[var(--ink-4)] no-underline md:hidden"
      >
        {t('createFormBackLink')}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 font-[family-name:var(--serif)] text-[34px] leading-none font-normal tracking-[-0.02em] md:text-[40px]">
            {t('createFormTitle')}
          </h1>
          <p className="mt-2 max-w-[520px] text-[17px] text-[var(--ink-3)] md:text-sm">
            {t('createFormDescription')}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href={listHref}
            className="hidden items-center rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3.5 py-2 text-[13px] text-[var(--ink-2)] no-underline md:inline-flex"
          >
            {t('cancelButton')}
          </Link>
          <button
            type="submit"
            form={formId}
            disabled={isPending}
            data-testid="create-student-submit"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--ink)] px-4 py-2 text-[13px] font-medium text-[var(--paper)] disabled:cursor-wait disabled:opacity-70 max-md:fixed max-md:inset-x-4 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] max-md:z-40 max-md:min-h-12 max-md:text-base max-md:shadow-lg"
          >
            <Check size={13} strokeWidth={2} aria-hidden="true" />
            {isPending ? t('createFormSubmitPending') : t('createFormSubmitButton')}
          </button>
        </div>
      </div>
    </header>
  );
};
