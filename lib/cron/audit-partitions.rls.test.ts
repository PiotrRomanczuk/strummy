/**
 * The dispatcher's audit_log partition job on the real database: service_role
 * may run the function through PostgREST, and a run with nothing to create is
 * a no-op. What the function itself does is covered in
 * lib/testing/rls/__tests__/audit-log-partitions.rls.test.ts.
 */

import { describeIfRls } from '@/lib/testing/rls';
import { AUDIT_PARTITION_MONTHS_AHEAD, ensureAuditPartitions } from './audit-partitions';

describeIfRls('ensureAuditPartitions', () => {
  it('runs on the database, also twice in a row', async () => {
    const done = { monthsAhead: AUDIT_PARTITION_MONTHS_AHEAD };
    await expect(ensureAuditPartitions()).resolves.toEqual(done);
    await expect(ensureAuditPartitions()).resolves.toEqual(done);
  });
});
