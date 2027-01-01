'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AITabs } from '@/components/ai/AITabs';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { ChatHeader } from './AIAssistant.Header';
import { ChatMessages } from './AIAssistant.Messages';
import { ChatInput } from './ChatInput';
import { ConversationList } from './ConversationList';
import { useAIChat } from './useAIChat';

/**
 * AI chat (design v2): one layout for every width. Desktop shows the list of
 * conversations as a 260 px column, phone opens it as a bottom sheet. The split
 * is made by CSS breakpoints, so there is no "mobile first, then correct" flash.
 */
export function AIAssistant() {
  const t = useTranslations('AI');
  const tNav = useTranslations('Nav');
  const chat = useAIChat();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { refreshConversations } = chat;

  useEffect(() => {
    refreshConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = chat.conversations.find((c) => c.id === chat.currentConversationId);
  const list = (closeAfter: boolean) => (
    <ConversationList
      conversations={chat.conversations}
      currentConversationId={chat.currentConversationId}
      isLoading={chat.isLoadingConversations}
      onSelect={(id) => {
        chat.loadConversation(id);
        if (closeAfter) setIsSheetOpen(false);
      }}
      onDelete={chat.removeConversation}
      onNew={() => {
        chat.startNewConversation();
        if (closeAfter) setIsSheetOpen(false);
      }}
    />
  );

  return (
    <div className="flex h-full flex-col gap-3">
      {/* The visible header is phone-only and an h2; the page still needs an h1 (#3756). */}
      <h1 className="sr-only">{tNav('ai-chat')}</h1>
      <AITabs className="mb-0 shrink-0" />
      <div
        data-testid="ai-assistant-card"
        className="flex min-h-0 grow overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]"
      >
        <aside className="hidden w-[260px] shrink-0 border-r border-[var(--rule)] bg-[var(--paper)] p-3 md:flex md:flex-col">
          {list(false)}
        </aside>
        <div className="flex min-w-0 grow flex-col">
          <ChatHeader
            title={current?.title ?? null}
            onOpenConversations={() => setIsSheetOpen(true)}
            onNew={chat.startNewConversation}
          />
          <ChatMessages
            messages={chat.messages}
            isStreaming={chat.isStreaming}
            onSend={chat.sendMessage}
          />
          <ChatInput onSend={chat.sendMessage} isDisabled={chat.isStreaming} />
        </div>
      </div>

      <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <SheetContent side="bottom" className="max-h-[80svh] gap-3 rounded-t-[18px] p-4 md:hidden">
          <SheetHeader className="p-0">
            <SheetTitle>{t('conversationsTitle')}</SheetTitle>
            <SheetDescription className="sr-only">
              {t('conversationsSheetDescription')}
            </SheetDescription>
          </SheetHeader>
          {list(true)}
        </SheetContent>
      </Sheet>
    </div>
  );
}
