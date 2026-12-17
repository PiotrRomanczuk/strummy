'use client';

import { useCallback, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { generateAssignmentStream } from '@/app/actions/ai';
import { Button } from '@/components/ui/button';
import { useAIStream } from '@/hooks/useAIStream';
import { logger } from '@/lib/logger';

interface Props {
  studentName: string;
  studentId?: string;
  /** Lowest level of the picked students; omitted when none is on record. */
  studentLevel?: string;
  recentSongs: string[];
  focusArea: string;
  /** Time until the due date ("5 days"); omitted without a date. */
  duration?: string;
  lessonTopic?: string;
  /** Called only when the teacher clicks "Insert into description". */
  onAssignmentGenerated: (assignment: string) => void;
  disabled?: boolean;
}

/**
 * "Generate task": the draft streams into its own card and reaches the
 * description only on "Insert" — it never overwrites what the teacher typed.
 */
export function AssignmentAI({
  studentName,
  studentId,
  studentLevel,
  recentSongs,
  focusArea,
  duration,
  lessonTopic,
  onAssignmentGenerated,
  disabled = false,
}: Props) {
  const t = useTranslations('Assignments');
  const [isDismissed, setIsDismissed] = useState(false);

  const streamAction = useCallback(async function* (
    params: Record<string, unknown>,
    _signal?: AbortSignal
  ) {
    yield* await generateAssignmentStream(params as Parameters<typeof generateAssignmentStream>[0]);
  }, []);

  const aiStream = useAIStream(streamAction, {
    onError: (error) => logger.error('[AssignmentAI] Streaming error:', error),
  });

  const handleGenerate = async () => {
    if (!studentName || aiStream.isStreaming) return;
    setIsDismissed(false);
    await aiStream.start({
      studentName,
      studentId,
      focusArea,
      recentSongs,
      lessonTopic,
      ...(studentLevel ? { skillLevel: studentLevel } : {}),
      ...(duration ? { timeAvailable: duration } : {}),
    });
  };

  const canGenerate = Boolean(studentName && focusArea && !disabled);
  const hasProposal = Boolean(aiStream.content) && !aiStream.isError && !isDismissed;

  return (
    <div className="mt-1 space-y-3" data-testid="assignment-ai">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={handleGenerate}
        disabled={!canGenerate || aiStream.isStreaming}
      >
        <Sparkles aria-hidden="true" />
        {t('aiGenerateButtonLabel')}
      </Button>

      {aiStream.isStreaming && (
        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {t('aiWriting')}
          <Button type="button" variant="link" size="sm" onClick={aiStream.cancel}>
            {t('aiCancel')}
          </Button>
        </div>
      )}

      {aiStream.isError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {t('aiError')}
        </div>
      )}

      {hasProposal && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            {t('aiProposal')}
          </div>
          <p className="mt-2 text-sm whitespace-pre-wrap">{aiStream.content}</p>
          {!aiStream.isStreaming && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onAssignmentGenerated(aiStream.content);
                  setIsDismissed(true);
                }}
              >
                {t('aiInsert')}
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={handleGenerate}>
                {t('aiRetry')}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setIsDismissed(true)}>
                {t('aiDismiss')}
              </Button>
            </div>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t('aiNoOverwriteHint')}</p>
    </div>
  );
}
