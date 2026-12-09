import '@/app/design-tokens.css';
import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { addDays, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from 'date-fns';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getLessonsInRange } from '@/lib/services/lessons-queries';
import { countPendingConflicts } from '@/lib/services/sync-conflict-queries';
import { MonthCalendar } from '@/components/lessons/MonthCalendar';
import { AttendanceReview } from '@/components/lessons/attendance/AttendanceReview';
import { HistoricalCalendarSync } from '@/components/lessons/integrations/HistoricalCalendarSync';
import { CalendarWebhookControl } from '@/components/lessons/integrations/CalendarWebhookControl';
import { IntegrationsSection } from '@/components/settings/IntegrationsSection';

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

export default async function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations('Calendar');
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
  const supabase = await createClient();
  const { data: googleIntegration } = isStaff
    ? await supabase
        .from('user_integrations')
        .select('user_id')
        .eq('user_id', user.id)
        .eq('provider', 'google')
        .maybeSingle()
    : { data: null };

  const isGoogleConnected = Boolean(googleIntegration);
  // Conflicts come from the Google sync, so there are none to count without it.
  const pendingConflictsCount =
    isStaff && isGoogleConnected ? await countPendingConflicts(supabase, profileId) : null;

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <div
        style={{
          background: 'var(--ivory)',
          color: 'var(--ink)',
          minHeight: '100%',
          padding: '28px 32px 64px',
        }}
      >
        <div className="mx-auto max-w-5xl space-y-6">
          <div>
            <div
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 11,
                color: 'var(--ink-4)',
                textTransform: 'uppercase',
                letterSpacing: '.16em',
              }}
            >
              {t('toolsEyebrow')}
            </div>
            <h1
              style={{
                margin: '4px 0 6px',
                fontFamily: 'var(--serif)',
                fontWeight: 400,
                fontSize: 40,
                letterSpacing: '-0.02em',
                fontStyle: 'italic',
              }}
            >
              {t('pageTitle')}
            </h1>
            <p style={{ color: 'var(--ink-3)', fontSize: 13 }}>{t('pageSubtitle')}</p>
          </div>

          <MonthCalendar
            lessons={lessons}
            month={month}
            now={now}
            showStudent={isTeacher || isAdmin}
          />

          {(isTeacher || isAdmin) && <AttendanceReview lessons={lessons} month={month} now={now} />}

          {isStaff && (
            <IntegrationsSection
              isGoogleConnected={isGoogleConnected}
              pendingConflictsCount={pendingConflictsCount}
            />
          )}

          {isStaff && isGoogleConnected && (
            <>
              <CalendarWebhookControl />
              <HistoricalCalendarSync />
            </>
          )}

          {isStaff && !isGoogleConnected && (
            <div
              style={{
                border: '1px dashed var(--rule)',
                borderRadius: 10,
                padding: 32,
                textAlign: 'center',
                color: 'var(--ink-4)',
                fontStyle: 'italic',
                fontFamily: 'var(--serif)',
                fontSize: 14,
              }}
            >
              {t('connectPrompt')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
