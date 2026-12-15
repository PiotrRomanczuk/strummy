import { getTranslations } from 'next-intl/server';

/** Right-hand panel when nothing is selected (or the assignment cannot be read). */
export const StudentAssignmentPickOne = async () => {
  const t = await getTranslations('Assignments');
  return (
    <div className="p-10 font-[family-name:var(--serif)] text-[var(--ink-4)] italic">
      {t('studentPickOne')}
    </div>
  );
};
