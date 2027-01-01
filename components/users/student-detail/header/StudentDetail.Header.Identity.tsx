import Link from 'next/link';
import { Calendar, ChevronRight, Mail, Music, Phone } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { avatarColorFor } from '@/components/shared/avatar-color.helpers';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { cn } from '@/lib/utils';
import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import type { StudentPreferences, StudentProfile } from '@/lib/services/student-detail-queries';
import type { StudentHealth } from '@/lib/services/student-health.helpers';

import { StudentAboutLine } from '../StudentDetail.About';
import { ShadowBadge } from '../../ShadowBadge';
import { INSTRUMENT_KEYS, LEVEL_KEYS, labelFor } from '../../student-labels.helpers';
import { HEALTH_LABEL_KEY, HealthBadge, formatDate, initialsFor } from '../student-detail.shared';

type Props = {
  profile: StudentProfile;
  preferences: StudentPreferences | null;
  /** Null when practice tracking is off: no health badge. */
  health: StudentHealth | null;
  /** Display name, already resolved with its fallbacks. */
  name: string;
  /** Anonymised profile: no marker address, no "unclaimed" badge. */
  isAnonymized?: boolean;
};

const MetaItem = ({
  icon,
  children,
  isDesktopOnly = false,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  /** Design v2 1f: a phone shows only instrument · level under the name. */
  isDesktopOnly?: boolean;
}) => (
  <span className={cn('flex items-center gap-1.5', isDesktopOnly && 'max-md:hidden')}>
    {icon}
    {children}
  </span>
);

const IdentityAvatar = ({ profile, name }: { profile: StudentProfile; name: string }) => (
  <div
    aria-hidden="true"
    // The one runtime value: the student's own colour has no class equivalent.
    style={{ backgroundColor: avatarColorFor(name, profile.avatarColor) }}
    className="grid size-14 shrink-0 place-items-center rounded-full max-md:hidden font-[family-name:var(--serif)] text-xl font-medium text-[var(--on-accent)] md:size-16 md:text-[22px]"
  >
    {initialsFor(profile.fullName, profile.email)}
  </div>
);

/** Avatar in the student's colour, title, health badge, meta line and the "about" chips. */
export const StudentHeaderIdentity = async ({
  profile,
  preferences,
  health,
  name,
  isAnonymized = false,
}: Props) => {
  const [t, locale] = await Promise.all([getTranslations('Users'), getLocale()]);
  const rawLevel = profile.skillLevel ?? preferences?.skillLevel ?? null;
  const level = rawLevel ? labelFor(LEVEL_KEYS, rawLevel, t) : null;
  const instrument = profile.instrument ? labelFor(INSTRUMENT_KEYS, profile.instrument, t) : null;
  const since = profile.startDate ?? profile.createdAt;

  const badges = (
    <>
      {SHOW_PRACTICE_FEATURES && health && (
        <HealthBadge status={health.status} label={t(HEALTH_LABEL_KEY[health.status])} />
      )}
      {profile.isShadow && !isAnonymized && <ShadowBadge />}
    </>
  );
  const meta = (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--ink-3)]">
        {(instrument || level) && (
          <MetaItem icon={<Music size={14} aria-hidden="true" />}>
            <span className="capitalize">{[instrument, level].filter(Boolean).join(' · ')}</span>
          </MetaItem>
        )}
        {since && (
          <MetaItem icon={<Calendar size={14} aria-hidden="true" />} isDesktopOnly>
            {t('detailSince', { date: formatDate(since, locale) })}
          </MetaItem>
        )}
        {profile.email && !isAnonymized && (
          <MetaItem icon={<Mail size={14} aria-hidden="true" />} isDesktopOnly>
            {profile.email}
          </MetaItem>
        )}
        {profile.phone && (
          <MetaItem icon={<Phone size={14} aria-hidden="true" />} isDesktopOnly>
            <span className="font-[family-name:var(--mono)]">{profile.phone}</span>
          </MetaItem>
        )}
      </div>
      <div className="max-md:hidden">
        <StudentAboutLine preferences={preferences} />
      </div>
    </>
  );

  return (
    <ListPageHeader
      className="min-w-0 flex-1 items-start gap-4 md:gap-5"
      titleClassName="m-0 text-[28px] font-medium leading-tight md:text-[32px]"
      leading={<IdentityAvatar profile={profile} name={name} />}
      title={name}
      titleExtra={badges}
      subtitle={meta}
    />
  );
};

/** "Students › Name" trail; the label is localised (it used to be English only). */
export const StudentHeaderBreadcrumb = async ({ name }: { name: string }) => {
  const t = await getTranslations('Users');
  return (
    <nav
      aria-label={t('detailBreadcrumbAria')}
      className="flex items-center gap-2 text-[13px] text-[var(--ink-4)] max-md:-my-2"
    >
      {/* Phone (design v2 1f): "← UCZNIOWIE" above the name, which is the title already. */}
      <Link
        href="/dashboard/users"
        className="text-inherit no-underline hover:text-[var(--ink)] max-md:inline-flex max-md:min-h-11 max-md:items-center max-md:gap-1.5 max-md:font-[family-name:var(--mono)] max-md:text-[11px] max-md:uppercase max-md:tracking-[.14em] max-md:before:content-['←']"
      >
        {t('detailBreadcrumbStudents')}
      </Link>
      <ChevronRight size={14} className="text-[var(--ink-5)] max-md:hidden" aria-hidden="true" />
      <span className="font-medium text-[var(--ink)] max-md:hidden">{name}</span>
    </nav>
  );
};
