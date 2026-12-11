import { AlertTriangle } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { GOAL_LABELS, GUITAR_LABELS } from '@/components/onboarding/onboarding.constants';
import { Button } from '@/components/ui/button';
import type { StudentPreferences, StudentProfile } from '@/lib/services/student-detail-queries';
import type { StudentHealth } from '@/lib/services/student-health.helpers';

const CHIP =
  'rounded-full border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-0.5 text-[11px] text-[var(--ink-3)]';

/**
 * What the student told onboarding: the guitars they own and their goals. The
 * level already sits in the header's meta line. Keys render as prose
 * (GUITAR_LABELS, GOAL_LABELS); an unrecognised key renders verbatim rather
 * than vanishing.
 */
export const StudentAboutLine = ({ preferences }: { preferences: StudentPreferences | null }) => {
  if (!preferences || (preferences.guitars.length === 0 && preferences.goals.length === 0)) {
    return null;
  }
  return (
    <div data-testid="student-about-line" className="mt-2.5 flex flex-wrap items-center gap-2">
      {preferences.guitars.map((guitar) => (
        <span key={guitar} className="ui-chip" data-testid="student-guitar-chip">
          {GUITAR_LABELS[guitar] ?? guitar}
        </span>
      ))}
      {preferences.goals.map((goal) => (
        <span key={goal} className={CHIP} data-testid="student-goal-chip">
          {GOAL_LABELS[goal] ?? goal}
        </span>
      ))}
    </div>
  );
};

type BannerProps = { profile: StudentProfile; health: StudentHealth };

/** Red "Needs attention" strip with a mailto Reach out, shown for at-risk students. */
export const StudentAttentionBanner = async ({ profile, health }: BannerProps) => {
  const t = await getTranslations('Users');
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--danger)_25%,var(--card))] bg-[color-mix(in_srgb,var(--danger)_10%,var(--card))] px-4 py-3.5">
      <AlertTriangle
        size={20}
        strokeWidth={2}
        className="text-[var(--danger)]"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 text-sm">
        <span className="font-semibold text-[var(--danger)]">{t('detailNeedsAttention')} · </span>
        <span className="text-[var(--ink-2)]">
          {health.daysSincePractice == null
            ? t('detailHealthNeverPracticed')
            : t('detailBannerNoPractice', { days: health.daysSincePractice })}
        </span>
      </div>
      {profile.email && (
        <Button asChild variant="destructive" size="sm">
          <a href={`mailto:${profile.email}`}>{t('detailReachOutLabel')}</a>
        </Button>
      )}
    </div>
  );
};
