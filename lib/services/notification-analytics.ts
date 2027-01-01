/**
 * Figures for `GET /api/admin/notification-analytics`: every `notification_log`
 * row since a date, read page by page because PostgREST caps one answer at
 * `max_rows`.
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import type { NotificationAnalytics, NotificationType } from '@/types/notifications';

type AdminClient = ReturnType<typeof createAdminClient>;

const PAGE_SIZE = 1000;

interface LogRow {
  status: string;
  notification_type: string;
  created_at: string;
}

async function readLogsSince(supabase: AdminClient, since: string): Promise<LogRow[]> {
  const rows: LogRow[] = [];
  for (;;) {
    // Ends on an empty page, so a server with a smaller cap is read to the end too.
    const { data, error } = await supabase
      .from('notification_log')
      .select('status, notification_type, created_at')
      .gte('created_at', since)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(`notification_log could not be read: ${error.message}`);
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

function countBy(rows: LogRow[], key: (row: LogRow) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return counts;
}

export async function readNotificationAnalytics(
  since: Date,
  // Admin client: platform-wide figures; the route requires the admin role.
  supabase: AdminClient = createAdminClient()
): Promise<NotificationAnalytics> {
  const rows = await readLogsSince(supabase, since.toISOString());
  const byStatus = countBy(rows, (row) => row.status);
  const rate = (status: string) =>
    rows.length > 0 ? Math.round(((byStatus.get(status) ?? 0) / rows.length) * 10000) / 100 : 0;
  const byDay = countBy(rows, (row) => new Date(row.created_at).toISOString().slice(0, 10));

  return {
    totalSent: rows.length,
    successRate: rate('sent'),
    failureRate: rate('failed'),
    bounceRate: rate('bounced'),
    optOutRate: rate('skipped'),
    sentByType: Object.fromEntries(countBy(rows, (row) => row.notification_type)) as Record<
      NotificationType,
      number
    >,
    sentByDay: [...byDay]
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}
