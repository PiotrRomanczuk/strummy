import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import type { PlatformPulse } from '@/lib/services/admin-dashboard-queries';
import type { AdminPlatform } from '@/lib/services/admin-platform-queries';
import { cn } from '@/lib/utils';

import { PulseDot, StringWaves } from '../DashboardPrimitives';
import { adminCardClass, adminEyebrowClass } from './admin-card.styles';
import { AdminServicesCard } from './AdminDashboard.Services';

type Metric = { v: string; l: string };

/** Compact pulse: three numbers over the string waves. */
const MobilePulse = ({ metrics }: { metrics: Metric[] }) => (
  <section className={cn(adminCardClass, 'relative overflow-hidden rounded-2xl px-[18px] py-4')}>
    <StringWaves />
    <div className="relative">
      <div className="flex items-center gap-2">
        <PulseDot color="var(--success)" size={6} />
        <span className={cn(adminEyebrowClass, 'text-[var(--success)]')}>Platform pulse</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2.5">
        {metrics.map((m) => (
          <div
            key={m.l}
            className="border-l border-[var(--rule)] pl-2.5 first:border-l-0 first:pl-0"
          >
            <div className="font-serif text-[22px] font-medium">{m.v}</div>
            <div className={cn(adminEyebrowClass, 'mt-0.5')}>{m.l}</div>
          </div>
        ))}
      </div>
    </div>
  </section>
);

/** Up to four quiet students, the longest silence in red. */
const MobileAtRisk = ({ platform }: { platform: AdminPlatform }) => (
  <section className={cn(adminCardClass, 'px-4 py-3.5')}>
    <div className={cn(adminEyebrowClass, 'mb-2 text-[var(--danger)]')}>
      At risk · {platform.atRiskCount} students
    </div>
    {platform.atRisk.slice(0, 4).map((s) => (
      <div
        key={s.id}
        className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-[var(--rule)] py-2 first:border-t"
      >
        <StudentInitials name={s.name} email={s.email} color={s.color} size={22} />
        <div className="min-w-0">
          <div className="truncate text-[12px] font-medium">{s.name ?? s.email}</div>
          <div className="text-[11px] text-[var(--ink-3)]">No practice · {s.daysQuiet} days</div>
        </div>
        <span
          className={cn(
            'font-mono text-[11px]',
            (s.daysQuiet ?? 0) > 21 ? 'text-[var(--danger)]' : 'text-[var(--warn)]'
          )}
        >
          {s.daysQuiet}d
        </span>
      </div>
    ))}
  </section>
);

/** Phone top from the admin mobile mockup: verdict, compact pulse, at-risk, services grid. */
export const AdminMobileTop = ({
  platform,
  totals,
  now,
}: {
  platform: AdminPlatform;
  totals: PlatformPulse;
  now: Date;
}) => {
  const { pulse } = platform;
  const date = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const metrics = [
    { v: pulse.active30.toLocaleString(), l: 'Active 30d' },
    { v: pulse.lessonsWeek.toLocaleString(), l: 'Lessons / wk' },
    { v: totals.totalSongs.toLocaleString(), l: 'Songs' },
  ];
  const verdict = `Healthy${platform.atRiskCount > 0 ? ` · ${platform.atRiskCount} watch` : ''}`;
  return (
    <div className="mb-3 flex flex-col gap-3">
      <div className="px-1 pt-1">
        <ListPageHeader eyebrow={`Platform · ${date}`} title={verdict} />
      </div>
      <MobilePulse metrics={metrics} />
      {platform.atRisk.length > 0 && <MobileAtRisk platform={platform} />}
      <AdminServicesCard />
      <div className="mt-1.5 text-center font-mono text-[11px] tracking-[.1em] text-[var(--ink-4)]">
        COHORTS · AUDIT · INVITES
      </div>
    </div>
  );
};
