'use client';

import { useTranslations } from 'next-intl';

import { FormPageHeader, FormTitleAccent } from '@/components/shared/FormPageHeader';

type Props = {
  mode: 'create' | 'edit';
  /** Where "back" and "Cancel" lead; edit returns to the assignment. */
  backHref: string;
  backLabel: string;
  /** Subtitle: the one-per-student note on create, "For: {student}" on edit. */
  subtitle: string;
  formId: string;
  isSaving: boolean;
};

/** Design v2 header, through the shared form header (breadcrumb, title, Cancel + submit). */
export const AssignmentCreateHeader = ({
  mode,
  backHref,
  backLabel,
  subtitle,
  formId,
  isSaving,
}: Props) => {
  const t = useTranslations('Assignments');
  const lead = mode === 'edit' ? t('createFormTitleEditLead') : t('createFormTitleNewLead');
  const noun = t('createFormTitleNoun');
  const submitLabel = isSaving
    ? t('createFormSavingButton')
    : mode === 'edit'
      ? t('createFormSaveChangesButton')
      : t('createFormSendButton');

  return (
    <FormPageHeader
      crumbLabel={backLabel}
      crumbHref={backHref}
      current={`${lead} ${noun}`}
      title={
        <>
          {lead} <FormTitleAccent>{noun}</FormTitleAccent>.
        </>
      }
      sub={subtitle}
      cancelHref={backHref}
      cancelLabel={t('createFormCancelLink')}
      submitLabel={submitLabel}
      formId={formId}
      isSaving={isSaving}
      submitTestId="assignment-submit"
    />
  );
};
