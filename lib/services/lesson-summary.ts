import type { SupabaseClient } from '@supabase/supabase-js';

import {
  buildSummaryUserMessage,
  polishDate,
  POST_LESSON_SUMMARY_PROMPT,
  POST_LESSON_SUMMARY_PROMPT_VERSION,
  type SummaryPromptInput,
} from '@/lib/ai/agents/post-lesson-summary-prompt';
import { isAiEnabled } from '@/lib/config/ai';
import { createLogger } from '@/lib/logger';
import {
  loadLessonMessage,
  publishLessonMessage,
  saveLessonDraft,
} from '@/lib/services/lesson-summary-draft';
import { buildTemplateSummary } from '@/lib/services/lesson-summary-template';
import { cancelPendingQueueEntries, sendNotification } from '@/lib/services/notification-service';

const log = createLogger('lesson-summary');

/**
 * Post-lesson summary (2026-10-21): the teacher's message to the student,
 * built from the lesson's own data (songs + statuses, notes, homework, next
 * lesson), kept as a draft until the teacher sends it as a lesson_recap
 * notification; sending puts it on the lesson for the student. When AI fails
 * or is switched off (lib/config/ai.ts), the same data fills a plain template,
 * so a lesson never ends without a summary. The caller checks the actor may manage the lesson.
 */

/** Same free model as the lesson draft unless overridden. */
export const summaryModel = () =>
  process.env.LESSON_SUMMARY_MODEL ||
  process.env.LESSON_DRAFT_MODEL ||
  'nvidia/nemotron-3.5-super-vl:free';

type Lesson = {
  id: string;
  student_id: string;
  teacher_id: string | null;
  scheduled_at: string;
  title: string | null;
  notes: string | null;
};
type SongRow = {
  status: string | null;
  notes: string | null;
  songs: { title: string; author: string | null } | null;
};

export type SummaryResult =
  | { ok: true; summary: string; sent?: boolean; isTemplate?: boolean }
  | { ok: false; code: 'not_found' | 'empty' | 'send_failed'; message: string };

async function loadLesson(supabase: SupabaseClient, lessonId: string): Promise<Lesson | null> {
  const { data } = await supabase
    .from('lessons')
    .select('id, student_id, teacher_id, scheduled_at, title, notes')
    .eq('id', lessonId)
    .is('deleted_at', null)
    .maybeSingle();
  return (data as Lesson | null) ?? null;
}

async function loadFirstName(supabase: SupabaseClient, profileId: string | null) {
  if (!profileId) return null;
  const { data } = await supabase
    .from('profiles')
    .select('first_name, full_name')
    .eq('id', profileId)
    .maybeSingle();
  return (data?.first_name || data?.full_name?.split(' ')[0] || null) as string | null;
}

async function loadNextLessonDate(supabase: SupabaseClient, lesson: Lesson) {
  const { data } = await supabase
    .from('lessons')
    .select('scheduled_at')
    .eq('student_id', lesson.student_id)
    .is('deleted_at', null)
    .neq('status', 'CANCELLED')
    .gt('scheduled_at', lesson.scheduled_at)
    .order('scheduled_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  return (data?.scheduled_at as string | undefined) ?? null;
}

async function loadPromptInput(
  supabase: SupabaseClient,
  lesson: Lesson
): Promise<SummaryPromptInput> {
  const [studentFirstName, teacherFirstName, songs, homework, nextLessonDate] = await Promise.all([
    loadFirstName(supabase, lesson.student_id),
    loadFirstName(supabase, lesson.teacher_id),
    supabase
      .from('lesson_songs')
      .select('status, notes, songs(title, author)')
      .eq('lesson_id', lesson.id),
    supabase
      .from('assignments')
      .select('title, checklist')
      .eq('lesson_id', lesson.id)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle(),
    loadNextLessonDate(supabase, lesson),
  ]);
  const checklist = (homework.data?.checklist as { text?: string }[] | null) ?? [];
  return {
    studentFirstName: studentFirstName ?? 'uczniu',
    teacherFirstName,
    lessonDate: lesson.scheduled_at,
    songs: ((songs.data ?? []) as unknown as SongRow[])
      .filter((r) => r.songs)
      .map((r) => ({
        title: r.songs!.title,
        artist: r.songs!.author,
        status: r.status,
        notes: r.notes,
      })),
    teacherNotes: lesson.notes,
    homework: homework.data
      ? {
          title: homework.data.title as string,
          checklist: checklist.map((c) => c.text ?? '').filter(Boolean),
        }
      : null,
    nextLessonDate,
  };
}

async function saveTemplateSummary(
  supabase: SupabaseClient,
  lessonId: string,
  input: SummaryPromptInput
): Promise<string> {
  const summary = buildTemplateSummary(input);
  await saveLessonDraft(supabase, lessonId, summary);
  return summary;
}

/**
 * The text offered while AI is off. It is saved only when the lesson has no text
 * yet: a saved one is the teacher's own and is replaced by "Save", never here.
 */
async function offerTemplateSummary(
  supabase: SupabaseClient,
  lessonId: string,
  input: SummaryPromptInput
): Promise<string> {
  const saved = await loadLessonMessage(supabase, lessonId);
  if (saved?.text?.trim()) return buildTemplateSummary(input);
  return saveTemplateSummary(supabase, lessonId, input);
}

export async function generateLessonSummary(
  supabase: SupabaseClient,
  lessonId: string,
  actorProfileId: string
): Promise<SummaryResult> {
  const lesson = await loadLesson(supabase, lessonId);
  if (!lesson) return { ok: false, code: 'not_found', message: 'Lesson not found' };
  const input = await loadPromptInput(supabase, lesson);
  if (!input.songs.length && !input.teacherNotes) {
    return {
      ok: false,
      code: 'empty',
      message: 'The lesson has no songs or notes to summarise yet',
    };
  }

  // AI off: the lesson's own data is the starting text, not a fallback after an error.
  if (!isAiEnabled()) {
    return { ok: true, summary: await offerTemplateSummary(supabase, lessonId, input) };
  }

  const model = summaryModel();
  let summary = '';
  let error: string | null = null;
  try {
    const { generateTextOutput } = await import('@/lib/ai/providers/text-output');
    const result = await generateTextOutput({
      model,
      systemPrompt: POST_LESSON_SUMMARY_PROMPT,
      userMessage: buildSummaryUserMessage(input),
      reasoningEffort: 'low',
    });
    summary = result.text.trim();
    if (!summary) error = `Empty answer (${result.finishReason ?? 'unknown'})`;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  await supabase.from('ai_generations').insert({
    profile_id: actorProfileId,
    generation_type: 'post_lesson_summary',
    agent_id: 'post-lesson-summary',
    model_id: model,
    provider: 'openrouter',
    input_params: {
      lessonId,
      promptVersion: POST_LESSON_SUMMARY_PROMPT_VERSION,
      songs: input.songs.length,
    },
    output_content: summary,
    is_successful: !error,
    error_message: error,
    context_entity_type: 'lesson',
    context_entity_id: lessonId,
  });
  if (error) {
    log.warn('[lesson-summary] generation failed, using the template', { lessonId, error });
    const template = await saveTemplateSummary(supabase, lessonId, input);
    return { ok: true, summary: template, isTemplate: true };
  }
  await saveLessonDraft(supabase, lessonId, summary);
  return { ok: true, summary };
}

/** E-mails (and in-app notifies) the draft, or the last sent text again, as a lesson_recap. */
export async function sendLessonSummary(
  supabase: SupabaseClient,
  lessonId: string
): Promise<SummaryResult> {
  const lesson = await loadLesson(supabase, lessonId);
  if (!lesson) return { ok: false, code: 'not_found', message: 'Lesson not found' };
  const text = (await loadLessonMessage(supabase, lessonId))?.text;
  if (!text?.trim()) return { ok: false, code: 'empty', message: 'No summary to send' };

  const result = await sendNotification({
    type: 'lesson_recap',
    recipientUserId: lesson.student_id,
    templateData: {
      lessonDate: polishDate(lesson.scheduled_at),
      lessonTitle: lesson.title,
      summary: text,
      lessonId,
      locale: 'pl',
    },
    entityType: 'lesson',
    entityId: lessonId,
    alwaysInApp: true,
  });
  if (!result.success)
    return { ok: false, code: 'send_failed', message: result.error ?? 'Notification failed' };
  // The completed-lesson trigger queued a generic recap; the summary replaces it.
  await cancelPendingQueueEntries('lesson', lessonId, 'lesson_recap');
  const sent = !result.skipped;
  if (sent) {
    // The message is out: failing now would read as "not sent" and invite a second mail.
    await publishLessonMessage(supabase, lessonId, text).catch((error: Error) =>
      log.error('[lesson-summary] sent, but not saved on the lesson', {
        lessonId,
        error: error.message,
      })
    );
  }
  return { ok: true, summary: text, sent };
}
