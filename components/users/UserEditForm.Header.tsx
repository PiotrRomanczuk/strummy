'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

type Props = {
  userId: string;
  name: string;
  /** `id` of the `<form>` the submit button belongs to. */
  formId: string;
  isSaving: boolean;
  isSaved: boolean;
};

/**
 * Header of the edit page (design v2, 3a): "← Profil" link, "Edytuj: <name>"
 * and, on the right, the saved mark + submit. On phones the submit is pinned
 * to the bottom above the tab bar, as on the "Dodaj ucznia" page.
 */
export const UserEditFormHeader = ({ userId, name, formId, isSaving, isSaved }: Props) => {
  const t = useTranslations('Users');

  return (
    <header className="mb-5 md:mb-6">
      <Link
        href={`/dashboard/users/${userId}`}
        className="mb-2 inline-flex min-h-11 items-center font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)] no-underline md:min-h-0"
      >
        {t('editFormBackLink')}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="m-0 font-[family-name:var(--serif)] text-[34px] leading-none font-normal tracking-[-0.02em] md:text-[40px]">
          {t('editFormTitle', { name })}
        </h1>
        <div className="flex items-center gap-2.5">
          {isSaved && (
            <span
              role="status"
              className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.12em] text-[var(--success)]"
            >
              {t('editFormSavedLabel')}
            </span>
          )}
          <button
            type="submit"
            form={formId}
            disabled={isSaving}
            data-testid="user-edit-submit"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--ink)] px-4 py-2 text-[13px] font-medium text-[var(--paper)] disabled:cursor-wait disabled:opacity-70 max-md:fixed max-md:inset-x-4 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] max-md:z-40 max-md:min-h-12 max-md:text-base max-md:shadow-lg"
          >
            <Check size={13} strokeWidth={2} aria-hidden="true" />
            {isSaving ? t('editFormSavingLabel') : t('editFormSaveButton')}
          </button>
        </div>
      </div>
    </header>
  );
};
