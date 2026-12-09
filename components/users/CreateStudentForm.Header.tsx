'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FormPageHeader, FormTitleAccent } from '@/components/shared/FormPageHeader';
import { Button } from '@/components/ui/button';

type Props = {
  /** `id` of the `<form>` the submit button belongs to. */
  formId: string;
  isPending: boolean;
};

/**
 * Header of the "Dodaj ucznia" page: the shared form header (breadcrumb, title
 * with a gold last word, Cancel + submit; on phones a back chevron on a sticky
 * toolbar), plus on phones (2c) the submit pinned to the bottom, above the tab bar.
 */
export const CreateStudentFormHeader = ({ formId, isPending }: Props) => {
  const t = useTranslations('Users');
  const title = t('createFormTitle');
  const lastSpace = title.lastIndexOf(' ');
  const submitLabel = isPending ? t('createFormSubmitPending') : t('createFormSubmitButton');

  return (
    <>
      <FormPageHeader
        crumbLabel={t('createFormCrumb')}
        crumbHref="/dashboard/users"
        current={t('createFormCrumbCurrent')}
        title={
          lastSpace > 0 ? (
            <>
              {title.slice(0, lastSpace + 1)}
              <FormTitleAccent>{title.slice(lastSpace + 1)}</FormTitleAccent>
            </>
          ) : (
            title
          )
        }
        sub={t('createFormDescription')}
        cancelHref="/dashboard/users"
        cancelLabel={t('cancelButton')}
        submitLabel={submitLabel}
        formId={formId}
        isSaving={isPending}
        submitTestId="create-student-submit"
        showSubmitOnPhone={false}
      />
      <Button
        type="submit"
        form={formId}
        disabled={isPending}
        size="lg"
        className="fixed inset-x-4 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-40 shadow-lg md:hidden"
      >
        <Check size={13} strokeWidth={2} aria-hidden="true" />
        {submitLabel}
      </Button>
    </>
  );
};
