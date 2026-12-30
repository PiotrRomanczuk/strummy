'use client';

import { useTranslations } from 'next-intl';

import { PlainFormHeader } from '@/components/shared/FormPageHeader';

type Props = {
  mode: 'create' | 'edit';
  /** Where "back" leads; edit returns to the assignment. */
  backHref: string;
  backLabel: string;
  /** Edit: whose homework it is, which an edit cannot change. */
  studentName?: string;
};

export const AssignmentCreateHeader = ({ mode, backHref, backLabel, studentName }: Props) => {
  const t = useTranslations('Assignments');
  return (
    <PlainFormHeader
      crumbLabel={backLabel}
      crumbHref={backHref}
      current={mode === 'edit' ? t('createFormEyebrowEdit') : t('createFormEyebrowNew')}
      sub={studentName ? t('createFormSubtitleEdit', { student: studentName }) : undefined}
      backLabel={t('createFormCancelLink')}
    />
  );
};
