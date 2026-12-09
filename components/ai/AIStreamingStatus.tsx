'use client';

import * as React from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Loader2, X, Check, AlertCircle, Sparkles, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { AIStreamStatus } from '@/hooks/useAIStream';

interface AIStreamingStatusProps {
  /** Current streaming status */
  status: AIStreamStatus;
  /** Token count (if available) */
  tokenCount?: number;
  /** Reasoning/thinking content (for models like DeepSeek R1) */
  reasoning?: string;
  /** Estimated total tokens (for progress calculation) */
  estimatedTotal?: number;
  /** Progress percentage (0-100) */
  progress?: number;
  /** Queue position */
  queuePosition?: number;
  /** Queue message */
  queueMessage?: string;
  /** Error message (if status is 'error') */
  error?: Error | null;
  /** Callback when cancel button is clicked */
  onCancel?: () => void;
  /** Callback when retry button is clicked */
  onRetry?: () => void;
  /** Optional className */
  className?: string;
}

const STATUS_LABEL_KEYS = {
  queued: 'streamingQueued',
  connecting: 'streamingConnecting',
  streaming: 'streamingInProgress',
  complete: 'streamingComplete',
  error: 'streamingError',
  cancelled: 'streamingCancelled',
} as const;

/** Row background per state (design v2 `.i-st`): gold tint while working, calm otherwise. */
const STATUS_TONE: Record<keyof typeof STATUS_LABEL_KEYS, string> = {
  queued: 'bg-[var(--gold-tint)]',
  connecting: 'bg-[var(--gold-tint)]',
  streaming: 'bg-[var(--gold-tint)]',
  complete: 'bg-[color-mix(in_srgb,var(--success)_12%,var(--card))]',
  error: 'bg-[color-mix(in_srgb,var(--danger)_10%,var(--card))]',
  cancelled: 'bg-[var(--rule-2)]',
};

function StatusIcon({ status }: { status: keyof typeof STATUS_LABEL_KEYS }) {
  const base = 'size-4 shrink-0';
  if (status === 'queued' || status === 'connecting') {
    return <Loader2 className={cn(base, 'animate-spin text-[var(--ink-3)]')} />;
  }
  if (status === 'streaming') {
    return <Sparkles className={cn(base, 'animate-pulse text-[var(--gold-2)]')} />;
  }
  if (status === 'complete') return <Check className={cn(base, 'text-[var(--success)]')} />;
  if (status === 'error') return <AlertCircle className={cn(base, 'text-[var(--danger)]')} />;
  return <X className={cn(base, 'text-[var(--ink-3)]')} />;
}

/**
 * Status row for AI streaming operations (design v2): state, token count,
 * reasoning toggle, cancel while running, error with "Ponów".
 */
export function AIStreamingStatus({
  status,
  tokenCount = 0,
  reasoning,
  estimatedTotal,
  progress: providedProgress,
  queueMessage,
  error,
  onCancel,
  onRetry,
  className,
}: AIStreamingStatusProps) {
  const t = useTranslations('AI');
  const format = useFormatter();
  const [isReasoningOpen, setIsReasoningOpen] = React.useState(false);

  const progress =
    providedProgress !== undefined
      ? providedProgress
      : estimatedTotal && tokenCount > 0
        ? Math.min((tokenCount / estimatedTotal) * 100, 100)
        : undefined;

  if (status === 'idle') return null;

  const isRunning = status === 'queued' || status === 'connecting' || status === 'streaming';
  const label = status === 'queued' && queueMessage ? queueMessage : t(STATUS_LABEL_KEYS[status]);

  return (
    <div
      className={cn('space-y-2 animate-in fade-in duration-300', className)}
      role="status"
      aria-live="polite"
    >
      <div
        className={cn(
          'flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] text-[var(--ink)]',
          STATUS_TONE[status]
        )}
      >
        <StatusIcon status={status} />
        <span className="font-medium">{label}</span>
        {tokenCount > 0 && (
          <span className="ml-auto font-mono text-[var(--ink-3)]">
            {format.number(tokenCount)}{' '}
            {tokenCount === 1 ? t('streamingTokenSingular') : t('streamingTokenPlural')}
          </span>
        )}
        {reasoning && (
          <button
            type="button"
            onClick={() => setIsReasoningOpen(!isReasoningOpen)}
            className={cn(
              'inline-flex items-center gap-1 text-[var(--gold-2)] underline-offset-2 hover:underline',
              tokenCount === 0 && 'ml-auto'
            )}
          >
            {isReasoningOpen ? t('streamingHideReasoning') : t('streamingShowReasoning')}
            <ChevronDown
              className={cn('size-3 transition-transform', isReasoningOpen && 'rotate-180')}
            />
          </button>
        )}
        {isRunning && onCancel && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onCancel}
            className="size-6"
            aria-label={t('streamingCancelAriaLabel')}
          >
            <X className="size-3" />
          </Button>
        )}
      </div>

      {progress !== undefined && status === 'streaming' && (
        <div className="space-y-1">
          <Progress value={progress} className="h-1" />
          <p className="text-right text-xs text-[var(--ink-3)]">{Math.round(progress)}%</p>
        </div>
      )}

      {reasoning && isReasoningOpen && (
        <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs animate-in fade-in duration-200">
          {reasoning}
        </div>
      )}

      {status === 'error' && error && (
        <div className="flex flex-col gap-2 rounded-lg border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_8%,var(--card))] p-3 text-sm sm:flex-row sm:items-center">
          <div className="grow text-[var(--ink)]">
            <p className="font-medium">{t('streamingErrorOccurred')}</p>
            <p className="mt-1 text-xs text-[var(--ink-3)]">{error.message}</p>
          </div>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              {t('streamingRetryButton')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
