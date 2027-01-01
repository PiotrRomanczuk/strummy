import { NextResponse } from 'next/server';
import { z } from 'zod';

import { parseId } from '@/lib/api/validate-id';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import {
  guardDemoAI,
  isDemoMutationBlocked,
  TEST_ACCOUNT_MUTATION_ERROR,
} from '@/lib/auth/test-account-guard';
import { isAiEnabled } from '@/lib/config/ai';
import { createLogger } from '@/lib/logger';
import { generateLessonSummary, sendLessonSummary } from '@/lib/services/lesson-summary';
import { loadLessonMessage, saveLessonDraft } from '@/lib/services/lesson-summary-draft';
import { managedLessonClient } from '@/lib/services/lesson-transcript-draft-access';

const log = createLogger('api:lessons:summary');

/** The free model can take ~60 s; sending adds the notification round-trip. */
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

const BodySchema = z
  .object({
    /** The teacher's edited text: saved as is, no generation. */
    text: z.string().trim().min(1).max(4000).optional(),
    /** Generate a fresh summary even if one is saved. */
    regenerate: z.boolean().optional(),
    /** E-mail and in-app notify the student after saving. */
    send: z.boolean().optional(),
  })
  .default({});

const STATUS_BY_CODE = { not_found: 404, empty: 409, already_sent: 409, send_failed: 502 } as const;

/** The request's body, or the 400 that says what is wrong with it. An empty body is `{}`. */
async function readBody(
  request: Request
): Promise<{ ok: true; data: z.infer<typeof BodySchema> } | { ok: false; response: NextResponse }> {
  let json: unknown = {};
  try {
    const raw = await request.text();
    json = raw ? JSON.parse(raw) : {};
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }),
    };
  }
  const body = BodySchema.safeParse(json);
  if (body.success) return { ok: true, data: body.data };
  return {
    ok: false,
    response: NextResponse.json(
      { error: 'Invalid body', issues: body.error.issues },
      { status: 400 }
    ),
  };
}

/** GET /api/lessons/[id]/summary — the saved summary and when it was generated / sent. */
export async function GET(request: Request, { params }: Params) {
  return withApiAuth(request, async (authed) => {
    const parsed = parseId((await params).id, 'Lesson');
    if (!parsed.ok) return parsed.response;
    const access = await managedLessonClient(parsed.id, authed, { isReadOnly: true });
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
    try {
      const message = await loadLessonMessage(access.supabase, parsed.id);
      return NextResponse.json({
        summary: message?.text ?? null,
        summary_generated_at: message?.updatedAt ?? null,
        summary_sent_at: message?.sentAt ?? null,
      });
    } catch (error) {
      log.error('[summary] read failed', {
        lessonId: parsed.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
  });
}

/**
 * POST /api/lessons/[id]/summary — the post-lesson message to the student.
 * Body: `{ text?, regenerate?, send? }`. Without `text`, generates from the
 * lesson's songs, notes and homework unless a summary is already saved
 * (`regenerate: true` forces it; with AI off a saved text is kept). `send: true` e-mails it as a lesson_recap;
 * 409 while the same message is being sent or was sent within the last minute.
 */
export async function POST(request: Request, { params }: Params) {
  return withApiAuth(request, async (authed) => {
    if (isDemoMutationBlocked(authed.flags.isDevelopment)) {
      return NextResponse.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
    }
    const parsed = parseId((await params).id, 'Lesson');
    if (!parsed.ok) return parsed.response;

    const body = await readBody(request);
    if (!body.ok) return body.response;

    const access = await managedLessonClient(parsed.id, authed);
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
    const { supabase } = access;

    try {
      if (body.data.text) {
        // With `send`, the text is saved once the send is claimed.
        if (!body.data.send) await saveLessonDraft(supabase, parsed.id, body.data.text);
      } else {
        const saved = await loadLessonMessage(supabase, parsed.id);
        if (!saved?.text || body.data.regenerate) {
          const demo = isAiEnabled() ? guardDemoAI(authed.flags.isDevelopment) : null;
          if (demo) return NextResponse.json({ error: demo.error }, { status: 403 });
          const generated = await generateLessonSummary(supabase, parsed.id, authed.profileId);
          if (!generated.ok) {
            return NextResponse.json(
              { error: generated.message, code: generated.code },
              { status: STATUS_BY_CODE[generated.code] }
            );
          }
        }
      }
      if (!body.data.send) {
        const message = await loadLessonMessage(supabase, parsed.id);
        return NextResponse.json({ summary: message?.text ?? '', sent: false });
      }
      const sent = await sendLessonSummary(supabase, parsed.id, body.data.text);
      if (!sent.ok)
        return NextResponse.json(
          { error: sent.message, code: sent.code },
          { status: STATUS_BY_CODE[sent.code] }
        );
      return NextResponse.json({ summary: sent.summary, sent: sent.sent ?? false });
    } catch (error) {
      log.error('[summary] failed', {
        lessonId: parsed.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return NextResponse.json({ error: 'Internal error' }, { status: 500 });
    }
  });
}
