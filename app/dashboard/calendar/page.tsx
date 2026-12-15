import '@/app/design-tokens.css';
import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { addDays, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from 'date-fns';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getLessonsInRange } from '@/lib/services/lessons-queries';
import { countPendingConflicts } from '@/lib/services/sync-conflict-queries';
import { CalendarPageAside } from '@/components/lessons/CalendarPage.Aside';
import { isGoogleConnectOffered } from '@/lib/config/google-connect';
import { CalendarPageHeader } from '@/components/lessons/CalendarPage.Header';
import { MonthCalendar } from '@/components/lessons/MonthCalendar';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});
const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500'],
  display: 'swap',
});
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz'],
  display: 'swap',
});

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

function parseMonth(value: string | string[] | undefined, fallback: Date): Date {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw && /^\d{4}-\d{2}$/.test(raw)) {
    const parsed = new Date(`${raw}-01T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback;
}

/** user_integrations is keyed by the auth id on purpose (lessons use profile ids). */
/**
 * Google link (keyed by the auth id) and, only when linked, the sync conflicts waiting for
 * review and whether a real-time sync channel is still active.
 */
async function loadIntegrationState(authUserId: string, profileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('user_integrations')
    .select('user_id')
    .eq('user_id', authUserId)
    .eq('provider', 'google')
    .maybeSingle();
  const isGoogleConnected = Boolean(data);
  if (!isGoogleConnected) {
    return { isGoogleConnected, pendingConflictsCount: null, isWebhookEnabled: false };
  }
  const [pendingConflictsCount, { data: webhooks }] = await Promise.all([
    countPendingConflicts(supabase, profileId),
    supabase
      .from('webhook_subscriptions')
      .select('id')
      .eq('user_id', authUserId)
      .eq('provider', 'google_calendar')
      .gt('expiration', Date.now())
      .limit(1),
  ]);
  return { isGoogleConnected, pendingConflictsCount, isWebhookEnabled: Boolean(webhooks?.length) };
}

export default async function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, profileId, isAdmin, isTeacher, isStudent } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/calendar');
  }

  const params = await searchParams;
  const now = new Date();
  const month = parseMonth(params.month, now);
  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });

  // lessons.teacher_id / student_id are profile ids. Since S2 the auth id is a
  // different uuid, so filtering by user.id returned nothing and the calendar
  // was empty for every teacher and student (walkthrough review, 2026-10-13).
  // user_integrations below is keyed by the auth id on purpose.
  const lessons = await getLessonsInRange(
    profileId,
    { isAdmin, isTeacher, isStudent },
    gridStart.toISOString(),
    addDays(gridEnd, 1).toISOString()
  );

  // Integrations (Google Calendar, Spotify) belong to staff; a student only sees their lessons.
  const isStaff = isTeacher || isAdmin;
  const integrations = isStaff
    ? await loadIntegrationState(user.id, profileId)
    : { isGoogleConnected: false, pendingConflictsCount: null, isWebhookEnabled: false };

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] md:px-8">
        <div className="mx-auto max-w-[1280px] space-y-5">
          <CalendarPageHeader canCreate={isStaff} />
          <div
            className={
              isStaff ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]' : 'max-w-5xl'
            }
          >
            <MonthCalendar lessons={lessons} month={month} now={now} showStudent={isStaff} />
            {isStaff && (
              <CalendarPageAside
                lessons={lessons}
                month={month}
                now={now}
                canConnectGoogle={isGoogleConnectOffered()}
                {...integrations}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
