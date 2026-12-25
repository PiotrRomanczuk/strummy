import { getTranslations } from 'next-intl/server';

import type { StudentProfile } from '@/lib/services/student-detail-queries';

/** One neutral line for an anonymised profile: nothing to invite, schedule or assign. */
export const StudentHeaderAnonymizedInfo = async () => {
  const t = await getTranslations('Users');
  return (
    <p
      data-testid="student-anonymized-info"
      className="m-0 rounded-xl border border-[var(--rule)] bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink-3)]"
    >
      {t('detailAnonymizedInfo')}
    </p>
  );
};

/** Design v2 1e: the strip under the header of a profile that has no account yet. */
export const StudentHeaderShadowInfo = async ({ profile }: { profile: StudentProfile }) => {
  const t = await getTranslations('Users');
  const firstName = profile.fullName?.trim().split(/\s+/)[0] || t('detailStudentFallback');

  return (
    <p
      data-testid="student-shadow-info"
      className="m-0 rounded-xl border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-4 py-3 text-sm text-[var(--ink-2)]"
    >
      {t('detailShadowInfo', { name: firstName })}
    </p>
  );
};
