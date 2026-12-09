'use client';

import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConversationItem } from './ConversationItem';
import type { AIConversationSummary } from '@/types/ai-conversation';

interface ConversationListProps {
  conversations: AIConversationSummary[];
  currentConversationId: string | null;
  isLoading: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}

/** "+ Nowa rozmowa" and the list of conversations: sidebar on desktop, sheet on phone. */
export function ConversationList({
  conversations,
  currentConversationId,
  isLoading,
  onSelect,
  onDelete,
  onNew,
}: ConversationListProps) {
  const t = useTranslations('AI');

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <Button onClick={onNew} className="w-full max-md:min-h-11">
        <Plus className="size-4" />
        {t('assistantNewConversationButton')}
      </Button>
      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
        {t('conversationsTitle')}
      </div>
      <div className="min-h-0 space-y-1 overflow-y-auto">
        {isLoading && conversations.length === 0 && (
          <div className="space-y-2" data-testid="ai-conversations-skeleton">
            <Skeleton className="h-9 w-4/5" />
            <Skeleton className="h-9 w-3/5" />
          </div>
        )}
        {!isLoading && conversations.length === 0 && (
          <p className="px-2 py-4 text-[13px] text-[var(--ink-3)]">
            {t('assistantEmptyConversations')}
          </p>
        )}
        {conversations.map((conv) => (
          <ConversationItem
            key={conv.id}
            conversation={conv}
            isActive={conv.id === currentConversationId}
            onSelect={() => onSelect(conv.id)}
            onDelete={() => onDelete(conv.id)}
          />
        ))}
      </div>
    </div>
  );
}
