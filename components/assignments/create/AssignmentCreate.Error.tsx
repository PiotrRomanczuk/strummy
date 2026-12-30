import { useTranslations } from 'next-intl';

/** The server refused or was not reached; what was typed is still in the form. */
export const AssignmentCreateError = ({ message }: { message: string }) => {
  const t = useTranslations('Assignments');
  return (
    <div
      role="alert"
      className="w-full rounded-lg border border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      <b>{t('createFormSaveErrorTitle')}</b>
      <div>{message}</div>
      <div>{t('createFormSaveErrorKept')}</div>
    </div>
  );
};
