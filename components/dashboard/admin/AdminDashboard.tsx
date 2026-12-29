import { SHOW_AI_FEATURES } from '@/lib/config/features';
import type { LockedAccount } from '@/app/actions/admin/lockout';
import type { AuditEntry } from '@/lib/services/admin-audit-queries';
import type { AdminPendingInvite, PlatformPulse } from '@/lib/services/admin-dashboard-queries';
import type { AdminPlatform } from '@/lib/services/admin-platform-queries';

import { AdminHealthProvider } from './AdminHealth';
import { AdminAtRiskCard } from './AdminDashboard.AtRisk';
import { AdminAuditCard } from './AdminDashboard.Audit';
import { AdminCohortsCard } from './AdminDashboard.Cohorts';
import { AdminGreeting } from './AdminDashboard.Greeting';
import { AdminPulseCard } from './AdminDashboard.Pulse';
import { AdminServicesCard } from './AdminDashboard.Services';
import { AdminAssistantStrip, AdminPendingCard } from './AdminDashboard.Side';
import { LockedAccountsCard } from './LockedAccountsCard';

type Props = {
  pulse: PlatformPulse;
  platform: AdminPlatform;
  audit: AuditEntry[];
  invites: AdminPendingInvite[];
  lockedAccounts: LockedAccount[];
  now: Date;
};

/**
 * Claude Design admin dashboard — "is the platform healthy, and who's stuck?":
 * pulse + trending churn, cohort health + services, audit log + invites.
 */
export const AdminDashboard = ({ pulse, platform, audit, invites, lockedAccounts, now }: Props) => {
  const top = platform.atRisk[0];
  return (
    <AdminHealthProvider>
      <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
        <AdminGreeting now={now} atRisk={platform.atRiskCount} />
        <div className="mt-4">
          <AdminPulseCard pulse={platform.pulse} totals={pulse} />
        </div>
        {/* One column on a phone in the order of the design (order-N); `contents` lets the
            cards of both desktop columns share it, and md: puts the two columns back. */}
        <div className="mt-3 flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-4">
          <div className="contents min-w-0 md:flex md:flex-col md:gap-3">
            <div className="order-2 md:order-none">
              <AdminAtRiskCard students={platform.atRisk} total={platform.atRiskCount} />
            </div>
            <div className="order-5 md:order-none">
              <AdminCohortsCard cohorts={platform.cohorts} total={platform.studentCount} />
            </div>
            <div className="order-6 md:order-none">
              <AdminAuditCard entries={audit} now={now} />
            </div>
          </div>
          <div className="contents min-w-0 md:flex md:flex-col md:gap-3">
            <div className="order-1 md:order-none">
              <AdminServicesCard />
            </div>
            <div className="order-4 md:order-none">
              <AdminPendingCard invites={invites} now={now} />
            </div>
            <div className="order-3 empty:hidden md:order-none">
              <LockedAccountsCard accounts={lockedAccounts} />
            </div>
            {SHOW_AI_FEATURES && (
              <div className="order-7 md:order-none">
                <AdminAssistantStrip topName={top ? (top.name ?? top.email) : null} />
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminHealthProvider>
  );
};
