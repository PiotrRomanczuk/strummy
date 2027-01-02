import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The post-lesson message before it is sent. A draft is a row of
 * `lesson_summary_drafts`, which only the lesson's teacher and admins may read;
 * `lessons.summary` is the text the student was sent.
 */
export type LessonMessage = {
  text: string | null;
  updatedAt: string | null;
  sentAt: string | null;
  /** The student has not been sent this text. */
  isDraft: boolean;
};

type MessageRow = {
  summary?: string | null;
  summary_generated_at?: string | null;
  summary_sent_at?: string | null;
  /** One draft per lesson, so PostgREST embeds an object; null for a student. */
  lesson_summary_drafts?: unknown;
};
type Draft = { body: string; updated_at: string };

const time = (value: string | null | undefined) => (value ? Date.parse(value) : 0);

/**
 * What the reader works with: the newer of the draft and the lesson's own text.
 * The lesson's text can be the newer one, and a draft itself: code from before
 * the drafts table stored them there.
 */
export function messageOf(row: MessageRow): LessonMessage {
  const draft = (row.lesson_summary_drafts ?? null) as Draft | null;
  const sentAt = row.summary_sent_at ?? null;
  if (draft && time(draft.updated_at) > time(row.summary_generated_at)) {
    return { text: draft.body, updatedAt: draft.updated_at, sentAt, isDraft: true };
  }
  const text = row.summary ?? null;
  return {
    text,
    updatedAt: row.summary_generated_at ?? null,
    sentAt,
    isDraft: text !== null && (!sentAt || time(row.summary_generated_at) > time(sentAt)),
  };
}

export async function loadLessonMessage(
  supabase: SupabaseClient,
  lessonId: string
): Promise<LessonMessage | null> {
  const { data, error } = await supabase
    .from('lessons')
    .select(
      'summary, summary_generated_at, summary_sent_at, lesson_summary_drafts(body, updated_at)'
    )
    .eq('id', lessonId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw new Error(`lesson-summary: read failed (${error.message})`);
  return data ? messageOf(data) : null;
}

export async function saveLessonDraft(
  supabase: SupabaseClient,
  lessonId: string,
  body: string
): Promise<void> {
  const { error } = await supabase
    .from('lesson_summary_drafts')
    .upsert({ lesson_id: lessonId, body }, { onConflict: 'lesson_id' });
  if (error) throw new Error(`lesson-summary: save failed (${error.message})`);
}

/**
 * After a send: the draft that was sent goes. One saved while the mail was going
 * out is the teacher's next text: it stays, stamped after the send so that
 * `messageOf` shows it.
 */
async function settleDraft(supabase: SupabaseClient, lessonId: string, sentText: string) {
  const { data: draft, error } = await supabase
    .from('lesson_summary_drafts')
    .select('body, updated_at')
    .eq('lesson_id', lessonId)
    .maybeSingle();
  if (error) throw new Error(`lesson-summary: draft read failed (${error.message})`);
  if (!draft) return;
  const drafts = supabase.from('lesson_summary_drafts');
  // `updated_at` is set by the database on every update.
  const change = draft.body === sentText ? drafts.delete() : drafts.update({ body: draft.body });
  // Only the version just read: a newer one is already stamped after the send.
  const settled = await change.eq('lesson_id', lessonId).eq('updated_at', draft.updated_at);
  if (settled.error)
    throw new Error(`lesson-summary: draft removal failed (${settled.error.message})`);
}

/** The draft becomes what the student was sent. */
export async function publishLessonMessage(
  supabase: SupabaseClient,
  lessonId: string,
  text: string
): Promise<void> {
  const at = new Date().toISOString();
  const published = await supabase
    .from('lessons')
    .update({ summary: text, summary_generated_at: at, summary_sent_at: at })
    .eq('id', lessonId);
  if (published.error)
    throw new Error(`lesson-summary: publish failed (${published.error.message})`);
  // Last: if this fails, the older draft loses to the text above.
  await settleDraft(supabase, lessonId, text);
}
