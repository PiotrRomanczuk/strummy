'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { generateAssignmentStream } from '@/app/actions/ai';
import { useAIStream } from '@/hooks/useAIStream';
import { AIAssistButton } from '@/components/lessons/shared/AIAssistButton';
import { AIStreamingStatus } from '@/components/ai';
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
  onAssignmentGenerated: (assignment: string) => void;
  disabled?: boolean;
}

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

  // Streaming action wrapper
  const streamAction = useCallback(async function* (
    params: Record<string, unknown>,
    _signal?: AbortSignal
  ) {
    yield* await generateAssignmentStream(params as Parameters<typeof generateAssignmentStream>[0]);
  }, []);

  // AI streaming hook
  const aiStream = useAIStream(streamAction, {
    onChunk: (content) => {
      onAssignmentGenerated(content);
    },
    onError: (error) => {
      logger.error('[AssignmentAI] Streaming error:', error);
    },
  });

  const handleGenerate = async () => {
    if (!studentName || aiStream.isStreaming) return;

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

  const canGenerate = studentName && focusArea && !disabled;

  return (
    <div className="space-y-3">
      <AIAssistButton
        onClick={handleGenerate}
        disabled={!canGenerate}
        label={t('aiGenerateButtonLabel')}
        status={aiStream.status}
        tokenCount={aiStream.tokenCount}
        onCancel={aiStream.cancel}
        className="mt-2"
      />

      {/* Streaming Status */}
      {(aiStream.isStreaming || aiStream.isError) && (
        <AIStreamingStatus
          status={aiStream.status}
          tokenCount={aiStream.tokenCount}
          reasoning={aiStream.reasoning}
          error={aiStream.error}
          onCancel={aiStream.cancel}
          onRetry={() => {
            aiStream.reset();
            handleGenerate();
          }}
        />
      )}
    </div>
  );
}
