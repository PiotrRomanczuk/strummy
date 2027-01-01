import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';

const log = createLogger('lesson-summary-claim');

/** How long a send may take, and how long the same text counts as the same click. */
const CLAIM_MS = 60_000;

type SentRow = {
  summary: string | null;
  summary_generated_at: string | null;
  summary_sent_at: string | null;
};

export type SummarySendClaim = {
  /** Nothing was sent: the lesson says again what it said before. */
  release: () => Promise<void>;
};

/**
 * A send is under way (claimed, not published yet: publishing stamps both times
 * with the same moment), or this very text went out a moment ago. A corrected
 * text may follow the first at once.
 */
function isSendRepeated(row: SentRow, text: string): boolean {
  if (!row.summary_sent_at) return false;
  if (Date.now() - Date.parse(row.summary_sent_at) >= CLAIM_MS) return false;
  const isPublished = row.summary_generated_at === row.summary_sent_at;
  return !isPublished || row.summary === text;
}

/**
 * Takes the right to send the lesson's message by stamping `summary_sent_at`
 * before the mail goes out. Only a caller who still sees the time it read gets
 * it, so of two clicks, tabs or API calls one sends. Null: another one has it.
 */
export async function claimSummarySend(
  supabase: SupabaseClient,
  lessonId: string,
  text: string
): Promise<SummarySendClaim | null> {
  const read = await supabase
    .from('lessons')
    .select('summary, summary_generated_at, summary_sent_at')
    .eq('id', lessonId)
    .maybeSingle();
  if (read.error) throw new Error(`lesson-summary: read failed (${read.error.message})`);
  const row = read.data as SentRow | null;
  if (!row || isSendRepeated(row, text)) return null;

  const previous = row.summary_sent_at;
  const claimedAt = new Date().toISOString();
  const update = supabase.from('lessons').update({ summary_sent_at: claimedAt }).eq('id', lessonId);
  const claimed = await (
    previous === null ? update.is('summary_sent_at', null) : update.eq('summary_sent_at', previous)
  ).select('id');
  if (claimed.error) throw new Error(`lesson-summary: claim failed (${claimed.error.message})`);
  if (!claimed.data?.length) return null;

  const release = async () => {
    const { error } = await supabase
      .from('lessons')
      .update({ summary_sent_at: previous })
      .eq('id', lessonId)
      .eq('summary_sent_at', claimedAt);
    if (error) log.error('claim not released', { lessonId, error: error.message });
  };
  return { release };
}
