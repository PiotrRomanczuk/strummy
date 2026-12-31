import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getGoogleClient } from '@/lib/google';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { google } from 'googleapis';
import { createLogger } from '@/lib/logger';
import { TablesInsert } from '@/types/database.types';
import { generateMonthChunks, determineLessonStatus } from '@/lib/services/calendar-bulk-import';
import { getBillingSettings } from '@/lib/services/billing/billing-queries';
import { MANUAL_REASON_TEXT } from '@/lib/services/calendar-attendee';
import { resolveImportStudent } from '@/lib/services/calendar-import-student';
import { eventDurationMinutes, isGuitarLesson } from '@/lib/calendar/calendar-utils';

const log = createLogger('calendar-sync-stream');
const activeSyncs = new Map<string, AbortController>();

export async function POST(request: Request) {
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();

  if (!user || !profileId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  if (!isAdmin && !isTeacher) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 });
  }

  const body = await request.json();
  const { startDate, endDate } = body as { startDate: string; endDate: string };

  if (!startDate || !endDate) {
    return new Response(JSON.stringify({ error: 'startDate and endDate required' }), {
      status: 400,
    });
  }

  const syncId = `${user.id}-${Date.now()}`;
  const abortController = new AbortController();
  activeSyncs.set(syncId, abortController);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        const adminClient = createAdminClient({ actorProfileId: profileId });
        // Past lessons the balance would charge are imported unconfirmed.
        const { billingStartOn } = await getBillingSettings(profileId);
        const oauthClient = await getGoogleClient(user.id);
        const calendar = google.calendar({ version: 'v3', auth: oauthClient });
        // A teacher imports only students they teach (or new ones); an admin any student.
        const teacher = { profileId, email: user.email || '', isAdmin: Boolean(isAdmin) };

        const chunks = generateMonthChunks(new Date(startDate), new Date(endDate));

        sendEvent({ type: 'init', syncId, totalMonths: chunks.length });

        const results = { imported: 0, skipped: 0, errors: 0, total: 0 };

        for (let i = 0; i < chunks.length; i++) {
          if (abortController.signal.aborted) {
            sendEvent({ type: 'cancelled', message: 'Sync cancelled by user' });
            controller.close();
            activeSyncs.delete(syncId);
            return;
          }

          const chunk = chunks[i];
          sendEvent({
            type: 'month_start',
            month: chunk.label,
            monthIndex: i + 1,
            totalMonths: chunks.length,
          });

          let pageToken: string | undefined;

          do {
            const response = await calendar.events.list({
              calendarId: 'primary',
              timeMin: chunk.start.toISOString(),
              timeMax: chunk.end.toISOString(),
              singleEvents: true,
              orderBy: 'startTime',
              maxResults: 250,
              pageToken,
            });

            const events = response.data.items || [];
            pageToken = response.data.nextPageToken || undefined;

            for (const event of events) {
              if (abortController.signal.aborted) break;

              results.total++;

              if (!isGuitarLesson(event)) {
                results.skipped++;
                continue;
              }

              // Dedup by google_event_id
              const { data: existing } = await adminClient
                .from('lessons')
                .select('id')
                .eq('google_event_id', event.id!)
                .single();

              if (existing) {
                results.skipped++;
                continue;
              }

              const student = await resolveImportStudent(adminClient, teacher, event.attendees);

              if (!student.ok) {
                // A failed lookup is an error; anything else waits for the teacher.
                const isError = student.reason === 'lookup_failed';
                if (isError) {
                  results.errors++;
                  log.error('Calendar import could not resolve the student', {
                    eventId: event.id,
                    detail: student.error,
                  });
                } else results.skipped++;
                sendEvent({
                  type: isError ? 'event_error' : 'event_skipped',
                  eventId: event.id,
                  title: event.summary,
                  ...(isError
                    ? { error: MANUAL_REASON_TEXT[student.reason] }
                    : { reason: MANUAL_REASON_TEXT[student.reason] }),
                });
                continue;
              }

              const startTime = event.start?.dateTime || event.start?.date || '';
              const lessonData: TablesInsert<'lessons'> = {
                student_id: student.studentId,
                teacher_id: profileId,
                title: event.summary || 'Guitar Lesson',
                notes: event.description || undefined,
                scheduled_at: startTime,
                duration_minutes: eventDurationMinutes(event.start?.dateTime, event.end?.dateTime),
                google_event_id: event.id!,
                status: determineLessonStatus(startTime, billingStartOn),
              };

              const { error: insertError } = await adminClient.from('lessons').insert(lessonData);

              if (insertError) {
                results.errors++;
                sendEvent({
                  type: 'event_error',
                  eventId: event.id,
                  title: event.summary,
                  error: insertError.message,
                });
              } else {
                results.imported++;
                sendEvent({
                  type: 'event_imported',
                  eventId: event.id,
                  title: event.summary,
                  status: lessonData.status,
                });
              }
            }
          } while (pageToken && !abortController.signal.aborted);
        }

        sendEvent({ type: 'complete', results });
        controller.close();
        activeSyncs.delete(syncId);
      } catch (error) {
        sendEvent({
          type: 'error',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        controller.close();
        activeSyncs.delete(syncId);
      }
    },
    cancel() {
      activeSyncs.delete(syncId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const url = new URL(request.url);
  const syncId = url.searchParams.get('syncId');

  if (!syncId) {
    return new Response(JSON.stringify({ error: 'syncId required' }), { status: 400 });
  }

  // syncId is formatted as `${user.id}-${timestamp}` — verify ownership
  if (!syncId.startsWith(user.id)) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 });
  }

  const controller = activeSyncs.get(syncId);
  if (controller) {
    controller.abort();
    activeSyncs.delete(syncId);
    return new Response(JSON.stringify({ success: true, message: 'Sync cancelled' }));
  }

  return new Response(JSON.stringify({ error: 'Sync not found' }), { status: 404 });
}
