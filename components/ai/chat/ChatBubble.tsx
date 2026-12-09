'use client';

import { useFormatter, useTranslations } from 'next-intl';
import ReactMarkdown from 'react-markdown';
import { normalizeNewlines } from '@/components/ai/ai-generation.helpers';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CopyReplyButton, FeedbackButtons } from './ChatBubble.Actions';
import type { ChatMessage } from './ai-chat.types';

interface ChatBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
  /** Resends the last user message; shown on error bubbles only. */
  onRetry?: () => void;
}

const TYPING_DELAYS = [
  '[animation-delay:0ms]',
  '[animation-delay:150ms]',
  '[animation-delay:300ms]',
];

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-1 py-1" aria-hidden="true">
      {TYPING_DELAYS.map((delay) => (
        <span
          key={delay}
          className={cn('size-1.5 animate-bounce rounded-full bg-[var(--ink-4)]', delay)}
        />
      ))}
    </div>
  );
}

const MARKDOWN_CLASSES =
  'prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-p:leading-relaxed prose-li:my-0.5 prose-headings:text-sm prose-headings:font-semibold prose-strong:font-semibold';

export function ChatBubble({ message, isStreaming = false, onRetry }: ChatBubbleProps) {
  const t = useTranslations('AI');
  const format = useFormatter();
  const isUser = message.role === 'user';
  const isSystem = message.role === 'system';
  const isAssistant = message.role === 'assistant';
  const isError = Boolean(message.isError);
  const isEmpty = !message.content.trim();
  const canReact = isAssistant && !isStreaming && !isError && !isEmpty;

  return (
    <div
      className={cn(
        'max-w-[88%] rounded-[14px] border px-3.5 py-2.5 text-[14px] leading-relaxed md:max-w-[78%]',
        isUser && 'ml-auto border-transparent bg-[var(--ink)] text-[var(--paper)]',
        isAssistant && 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink)]',
        isSystem && 'max-w-full border-transparent bg-[var(--gold-tint)] text-[var(--ink)]',
        isError && 'border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_8%,var(--card))]'
      )}
      data-testid={isError ? 'ai-message-error' : undefined}
    >
      {isAssistant && (
        <div className="mb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
          {t('chatBubbleAssistantLabel')}
        </div>
      )}

      {isEmpty && isStreaming && <TypingIndicator />}
      {!isEmpty && isAssistant && !isError && (
        <div className={MARKDOWN_CLASSES}>
          <ReactMarkdown>{normalizeNewlines(message.content)}</ReactMarkdown>
        </div>
      )}
      {!isEmpty && (!isAssistant || isError) && (
        <p className="whitespace-pre-wrap">{message.content}</p>
      )}

      {isError && onRetry && (
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          {t('streamingRetryButton')}
        </Button>
      )}

      {!isSystem && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span
            className={cn('font-mono text-[12px]', isUser ? 'opacity-60' : 'text-[var(--ink-4)]')}
          >
            {format.dateTime(message.timestamp, { hour: '2-digit', minute: '2-digit' })}
          </span>
          {canReact && (
            <span className="ml-auto flex flex-wrap items-center gap-1">
              {message.id && <FeedbackButtons messageId={message.id} />}
              <CopyReplyButton text={message.content} />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
