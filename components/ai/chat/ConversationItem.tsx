'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AIConversationSummary } from '@/types/ai-conversation';

interface ConversationItemProps {
  conversation: AIConversationSummary;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

/** One row of the conversation list; deleting asks for confirmation in the row. */
export function ConversationItem({
  conversation,
  isActive,
  onSelect,
  onDelete,
}: ConversationItemProps) {
  const t = useTranslations('AI');
  const format = useFormatter();
  const [isConfirming, setIsConfirming] = useState(false);
  const hasTitle = Boolean(conversation.title);
  const title = conversation.title || t('conversationItemUntitled');
  const dateLabel = format.dateTime(new Date(conversation.updated_at), {
    month: 'short',
    day: 'numeric',
  });

  if (isConfirming) {
    return (
      <div
        role="group"
        aria-label={t('conversationDeleteConfirm', { title })}
        className="flex flex-wrap items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--danger)_8%,var(--card))] px-3 py-2"
      >
        <span className="min-w-0 grow text-[13px] text-[var(--ink)]">
          {t('conversationDeleteConfirm', { title })}
        </span>
        <Button
          size="sm"
          variant="destructive"
          onClick={() => {
            setIsConfirming(false);
            onDelete();
          }}
        >
          {t('conversationDeleteYes')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setIsConfirming(false)}>
          {t('conversationDeleteCancel')}
        </Button>
      </div>
    );
  }

  // Select and delete are siblings, not nested (nested buttons are invalid HTML).
  return (
    <div
      className={cn(
        'group flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] transition-colors',
        isActive ? 'bg-[var(--rule-2)]' : 'hover:bg-[var(--rule-2)]'
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-current={isActive ? 'true' : undefined}
        className="min-w-0 grow text-left max-md:min-h-11"
      >
        <span
          className={cn(
            'block truncate',
            hasTitle ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-3)]'
          )}
        >
          {title}
        </span>
        <span className="block font-mono text-[12px] text-[var(--ink-4)]">{dateLabel}</span>
      </button>
      <button
        type="button"
        onClick={() => setIsConfirming(true)}
        aria-label={t('conversationItemDeleteAriaLabel', { title })}
        className={cn(
          'shrink-0 rounded p-1.5 text-[var(--ink-3)] hover:text-[var(--danger)] focus-visible:opacity-100 max-md:size-11 max-md:p-0',
          isActive
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100'
        )}
      >
        <X className="mx-auto size-4" />
      </button>
    </div>
  );
}
