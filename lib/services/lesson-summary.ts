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
import { claimSummarySend } from '@/lib/services/lesson-summary-claim';
import {
  loadLessonMessage,
  publishLessonMessage,
  saveLessonDraft,
} from '@/lib/services/lesson-summary-draft';
import {
  loadSummaryInput,
  loadSummaryLesson,
  type SummaryLesson,
} from '@/lib/services/lesson-summary-input';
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

export type SummaryResult =
  | { ok: true; summary: string; sent?: boolean; isTemplate?: boolean }
  | { ok: false; code: 'not_found' | 'empty' | 'send_failed' | 'already_sent'; message: string };

const hasMaterial = (input: SummaryPromptInput) =>
  input.songs.length > 0 || Boolean(input.teacherNotes);

async function saveTemplateSummary(
  supabase: SupabaseClient,
  lessonId: string,
  input: SummaryPromptInput
): Promise<string> {
  const summary = buildTemplateSummary(input);
  await saveLessonDraft(supabase, lessonId, summary);
  return summary;
}

const EMPTY: SummaryResult = {
  ok: false,
  code: 'empty',
  message: 'The lesson has no songs or notes to summarise yet',
};

/**
 * The text offered while AI is off. A saved one is the teacher's own and is
 * never replaced here. `seenText` is what the teacher had on screen: when that is
 * the saved text, they cleared it to start over and get a fresh one, unsaved;
 * otherwise (it was written in another tab) they get the saved text back.
 */
async function offerTemplateSummary(
  supabase: SupabaseClient,
  lessonId: string,
  input: SummaryPromptInput,
  seenText?: string | null
): Promise<SummaryResult> {
  const saved = (await loadLessonMessage(supabase, lessonId))?.text?.trim();
  if (saved && saved !== seenText?.trim()) return { ok: true, summary: saved };
  if (!hasMaterial(input)) return EMPTY;
  if (saved) return { ok: true, summary: buildTemplateSummary(input) };
  return { ok: true, summary: await saveTemplateSummary(supabase, lessonId, input) };
}

type ModelAnswer = { summary: string; error: string | null };

async function askModel(model: string, input: SummaryPromptInput): Promise<ModelAnswer> {
  try {
    const { generateTextOutput } = await import('@/lib/ai/providers/text-output');
    const result = await generateTextOutput({
      model,
      systemPrompt: POST_LESSON_SUMMARY_PROMPT,
      userMessage: buildSummaryUserMessage(input),
      reasoningEffort: 'low',
    });
    const summary = result.text.trim();
    return {
      summary,
      error: summary ? null : `Empty answer (${result.finishReason ?? 'unknown'})`,
    };
  } catch (e) {
    return { summary: '', error: e instanceof Error ? e.message : String(e) };
  }
}

export async function generateLessonSummary(
  supabase: SupabaseClient,
  lessonId: string,
  actorProfileId: string,
  seenText?: string | null
): Promise<SummaryResult> {
  const lesson = await loadSummaryLesson(supabase, lessonId);
  if (!lesson) return { ok: false, code: 'not_found', message: 'Lesson not found' };
  const input = await loadSummaryInput(supabase, lesson);
  // AI off: the lesson's own data is the starting text, not a fallback after an error.
  if (!isAiEnabled()) return offerTemplateSummary(supabase, lessonId, input, seenText);
  if (!hasMaterial(input)) return EMPTY;

  const model = summaryModel();
  const { summary, error } = await askModel(model, input);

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

const ALREADY_SENT: SummaryResult = {
  ok: false,
  code: 'already_sent',
  message: 'The summary is being sent or was just sent',
};

const notifyStudent = (lesson: SummaryLesson, summary: string) =>
  sendNotification({
    type: 'lesson_recap',
    recipientUserId: lesson.student_id,
    templateData: {
      lessonDate: polishDate(lesson.scheduled_at),
      lessonTitle: lesson.title,
      summary,
      lessonId: lesson.id,
      locale: 'pl',
    },
    entityType: 'lesson',
    entityId: lesson.id,
    alwaysInApp: true,
  });

/**
 * E-mails (and in-app notifies) the draft, or the last sent text again, as a
 * lesson_recap. The send is claimed first, so a double click mails once.
 */
export async function sendLessonSummary(
  supabase: SupabaseClient,
  lessonId: string
): Promise<SummaryResult> {
  const lesson = await loadSummaryLesson(supabase, lessonId);
  if (!lesson) return { ok: false, code: 'not_found', message: 'Lesson not found' };
  const text = (await loadLessonMessage(supabase, lessonId))?.text;
  if (!text?.trim()) return { ok: false, code: 'empty', message: 'No summary to send' };

  const claim = await claimSummarySend(supabase, lessonId, text);
  if (!claim) return ALREADY_SENT;
  const result = await notifyStudent(lesson, text).catch(async (error: unknown) => {
    await claim.release();
    throw error;
  });
  const sent = result.success && !result.skipped;
  if (!sent) await claim.release();
  if (!result.success)
    return { ok: false, code: 'send_failed', message: result.error ?? 'Notification failed' };
  // The completed-lesson trigger queued a generic recap; the summary replaces it.
  await cancelPendingQueueEntries('lesson', lessonId, 'lesson_recap');
  if (sent) {
    // The message is out: failing now would read as "not sent" and invite a second mail.
    await publishLessonMessage(supabase, lessonId, text).catch((error: Error) =>
      log.error('[lesson-summary] sent, but its text was not saved on the lesson', {
        lessonId,
        error: error.message,
      })
    );
  }
  return { ok: true, summary: text, sent };
}
