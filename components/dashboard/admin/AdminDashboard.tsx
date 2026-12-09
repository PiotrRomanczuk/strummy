import type { LockedAccount } from '@/app/actions/admin/lockout';
import type { AuditEntry } from '@/lib/services/admin-audit-queries';
import type { AdminPendingInvite, PlatformPulse } from '@/lib/services/admin-dashboard-queries';
import type { AdminPlatform } from '@/lib/services/admin-platform-queries';

import { AdminHealthProvider } from './AdminHealth';
import { AdminAtRiskCard } from './AdminDashboard.AtRisk';
import { AdminAuditCard } from './AdminDashboard.Audit';
import { AdminCohortsCard } from './AdminDashboard.Cohorts';
import { AdminGreeting } from './AdminDashboard.Greeting';
import { AdminMobileTop } from './AdminDashboard.Mobile';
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

const agoLabel = (iso: string, now: Date) => {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
  return mins < 60
    ? `${mins}m ago`
    : mins < 1440
      ? `${Math.floor(mins / 60)}h ago`
      : `${Math.floor(mins / 1440)}d ago`;
};

/**
 * Claude Design admin dashboard — "is the platform healthy, and who's stuck?":
 * pulse + trending churn, cohort health + services, audit log + invites.
 */
export const AdminDashboard = ({ pulse, platform, audit, invites, lockedAccounts, now }: Props) => {
  const agoById = Object.fromEntries(audit.map((a) => [a.id, agoLabel(a.at, now)]));
  const top = platform.atRisk[0];
  return (
    <AdminHealthProvider>
      <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
        <div className="md:hidden">
          <AdminMobileTop platform={platform} totals={pulse} now={now} />
        </div>
        <div className="hidden md:block">
          <AdminGreeting now={now} atRisk={platform.atRiskCount} />
          <div className="mt-4">
            <AdminPulseCard pulse={platform.pulse} totals={pulse} />
          </div>
        </div>
        <div className="mt-3 grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="hidden md:block">
              <AdminAtRiskCard students={platform.atRisk} total={platform.atRiskCount} />
            </div>
            <AdminCohortsCard cohorts={platform.cohorts} total={platform.studentCount} />
            <AdminAuditCard entries={audit} agoById={agoById} />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="hidden md:block">
              <AdminServicesCard />
            </div>
            <AdminPendingCard invites={invites} now={now} />
            <LockedAccountsCard accounts={lockedAccounts} />
            <AdminAssistantStrip topName={top ? (top.name ?? top.email) : null} />
          </div>
        </div>
      </div>
    </AdminHealthProvider>
  );
};
