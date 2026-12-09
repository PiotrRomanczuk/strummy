import Link from 'next/link';
import { Calendar, ChevronRight, Mail, Music, Phone } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { avatarColorFor } from '@/components/shared/avatar-color.helpers';
import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import type { StudentPreferences, StudentProfile } from '@/lib/services/student-detail-queries';
import type { StudentHealth } from '@/lib/services/student-health.helpers';

import { StudentAboutLine } from './StudentDetail.About';
import { ShadowBadge } from './ShadowBadge';
import { INSTRUMENT_KEYS, LEVEL_KEYS, labelFor } from './student-labels.helpers';
import { HEALTH_LABEL_KEY, HealthBadge, formatDate, initialsFor } from './student-detail.shared';

type Props = {
  profile: StudentProfile;
  preferences: StudentPreferences | null;
  health: StudentHealth;
  /** Display name, already resolved with its fallbacks. */
  name: string;
};

const MetaItem = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => (
  <span className="flex items-center gap-1.5">
    {icon}
    {children}
  </span>
);

/** Avatar in the student's colour, H1, health badge, meta line and the "about" chips. */
export const StudentHeaderIdentity = async ({ profile, preferences, health, name }: Props) => {
  const [t, locale] = await Promise.all([getTranslations('Users'), getLocale()]);
  const rawLevel = profile.skillLevel ?? preferences?.skillLevel ?? null;
  const level = rawLevel ? labelFor(LEVEL_KEYS, rawLevel, t) : null;
  const instrument = profile.instrument ? labelFor(INSTRUMENT_KEYS, profile.instrument, t) : null;
  const since = profile.startDate ?? profile.createdAt;

  return (
    <div className="flex min-w-0 flex-1 items-start gap-4 md:gap-5">
      <div
        aria-hidden="true"
        // The one runtime value: the student's own colour has no class equivalent.
        style={{ backgroundColor: avatarColorFor(name, profile.avatarColor) }}
        className="grid size-14 shrink-0 place-items-center rounded-full font-[family-name:var(--serif)] text-xl font-medium text-[var(--on-accent)] md:size-16 md:text-[22px]"
      >
        {initialsFor(profile.fullName, profile.email)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="m-0 font-[family-name:var(--serif)] text-[28px] font-medium leading-tight tracking-[-0.02em] md:text-[32px]">
            {name}
          </h1>
          {SHOW_PRACTICE_FEATURES && (
            <HealthBadge status={health.status} label={t(HEALTH_LABEL_KEY[health.status])} />
          )}
          {profile.isShadow && <ShadowBadge />}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--ink-3)]">
          {(instrument || level) && (
            <MetaItem icon={<Music size={14} aria-hidden="true" />}>
              <span className="capitalize">{[instrument, level].filter(Boolean).join(' · ')}</span>
            </MetaItem>
          )}
          {since && (
            <MetaItem icon={<Calendar size={14} aria-hidden="true" />}>
              {t('detailSince', { date: formatDate(since, locale) })}
            </MetaItem>
          )}
          {profile.email && (
            <MetaItem icon={<Mail size={14} aria-hidden="true" />}>{profile.email}</MetaItem>
          )}
          {profile.phone && (
            <MetaItem icon={<Phone size={14} aria-hidden="true" />}>
              <span className="font-[family-name:var(--mono)]">{profile.phone}</span>
            </MetaItem>
          )}
        </div>
        <StudentAboutLine preferences={preferences} />
      </div>
    </div>
  );
};

/** "Students › Name" trail; the label is localised (it used to be English only). */
export const StudentHeaderBreadcrumb = async ({ name }: { name: string }) => {
  const t = await getTranslations('Users');
  return (
    <nav
      aria-label={t('detailBreadcrumbAria')}
      className="flex items-center gap-2 text-[13px] text-[var(--ink-4)]"
    >
      <Link href="/dashboard/users" className="text-inherit no-underline hover:text-[var(--ink)]">
        {t('detailBreadcrumbStudents')}
      </Link>
      <ChevronRight size={14} className="text-[var(--ink-5)]" aria-hidden="true" />
      <span className="font-medium text-[var(--ink)]">{name}</span>
    </nav>
  );
};
