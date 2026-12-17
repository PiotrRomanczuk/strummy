import {
  getParentChildOverview,
  getParentChildren,
  resolveActiveChildId,
} from '@/lib/services/parent-dashboard-queries';

import { getBillingSummary } from '@/lib/services/billing/family-billing-queries';

import { ParentDashboard } from './ParentDashboard';
import { themeFontClass } from '@/components/shared/fonts.constants';

/**
 * Server wrapper: resolves the parent's linked children, picks the active
 * child (from the ?child= query param), loads that child's check-in overview,
 * and hands it all to the presentational dashboard.
 */
export async function ParentView({
  profileId,
  childParam,
}: {
  /** profiles.id, not the auth id -- profiles.parent_id references profiles(id). */
  profileId: string;
  childParam: string | undefined;
}) {
  const now = new Date();
  const childrenList = await getParentChildren(profileId);
  const activeChildId = resolveActiveChildId(childrenList, childParam);
  const [child, billing] = activeChildId
    ? await Promise.all([
        getParentChildOverview(activeChildId, now),
        getBillingSummary(activeChildId),
      ])
    : [null, null];

  return (
    <div className={themeFontClass}>
      <ParentDashboard
        childrenList={childrenList}
        activeChildId={activeChildId}
        child={child}
        billing={billing}
      />
    </div>
  );
}
