'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FormPageHeader, FormTitleAccent } from '@/components/shared/FormPageHeader';
import { Button } from '@/components/ui/button';

type Props = {
  userId: string;
  name: string;
  /** `id` of the `<form>` the submit button belongs to. */
  formId: string;
  isSaving: boolean;
  isSaved: boolean;
};

/**
 * Header of the edit page (design v2, 3a): the shared form header (breadcrumb,
 * "Edytuj: <name>" with the name in gold, saved mark, Cancel + submit) and, on
 * phones, the submit pinned to the bottom above the tab bar, as on "Dodaj ucznia".
 */
export const UserEditFormHeader = ({ userId, name, formId, isSaving, isSaved }: Props) => {
  const t = useTranslations('Users');
  const title = t('editFormTitle', { name });
  const nameAt = title.lastIndexOf(name);
  const submitLabel = isSaving ? t('editFormSavingLabel') : t('editFormSaveButton');

  return (
    <>
      <FormPageHeader
        crumbLabel={t('createFormCrumb')}
        crumbHref="/dashboard/users"
        current={name}
        title={
          nameAt >= 0 ? (
            <>
              {title.slice(0, nameAt)}
              <FormTitleAccent>{name}</FormTitleAccent>
              {title.slice(nameAt + name.length)}
            </>
          ) : (
            title
          )
        }
        cancelHref={`/dashboard/users/${userId}`}
        cancelLabel={t('cancelButton')}
        submitLabel={submitLabel}
        formId={formId}
        isSaving={isSaving}
        submitTestId="user-edit-submit"
        showSubmitOnPhone={false}
        extraActions={
          isSaved ? (
            <span
              role="status"
              className="self-center font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.12em] text-[var(--success)]"
            >
              {t('editFormSavedLabel')}
            </span>
          ) : null
        }
      />
      <Button
        type="submit"
        form={formId}
        disabled={isSaving}
        size="lg"
        className="fixed inset-x-4 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-40 shadow-lg md:hidden"
      >
        <Check size={13} strokeWidth={2} aria-hidden="true" />
        {submitLabel}
      </Button>
    </>
  );
};
