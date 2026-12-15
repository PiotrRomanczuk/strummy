'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ChatHeaderProps {
  title: string | null;
  onOpenConversations: () => void;
  onNew: () => void;
}

/** Phone-only header of the chat: back, conversation title, "Rozmowy" and "+". */
export function ChatHeader({ title, onOpenConversations, onNew }: ChatHeaderProps) {
  const t = useTranslations('AI');

  return (
    <header className="flex items-center justify-between gap-2 border-b border-[var(--rule)] px-3 py-2 md:hidden">
      <div className="flex min-w-0 items-center gap-1">
        <Button variant="ghost" size="icon" asChild className="size-11 shrink-0">
          <Link href="/dashboard" aria-label={t('chatBackAriaLabel')}>
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <h2 className="truncate text-[15px] font-medium text-[var(--ink)]">
          {title || t('conversationItemUntitled')}
        </h2>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="outline" size="sm" className="min-h-11" onClick={onOpenConversations}>
          {t('conversationsTitle')}
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="size-11"
          onClick={onNew}
          aria-label={t('assistantNewConversationAriaLabel')}
        >
          <Plus className="size-4" />
        </Button>
      </div>
    </header>
  );
}
