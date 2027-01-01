'use client';

import { useEffect, useRef } from 'react';
import { ChatBubble } from './ChatBubble';
import { SuggestedPrompts } from './SuggestedPrompts';
import type { ChatMessage } from './ai-chat.types';

interface ChatMessagesProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  onSend: (message: string) => void;
}

/** Scrolling transcript; a failed last turn offers "Ponów" (resends the last user message). */
export function ChatMessages({ messages, isStreaming, onSend }: ChatMessagesProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const hasUserMessages = messages.some((m) => m.role === 'user');
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const lastIndex = messages.length - 1;

  return (
    <div ref={scrollRef} className="min-h-0 grow overflow-y-auto px-4 py-4 md:px-7">
      <section data-testid="ai-messages" className="flex flex-col gap-3">
        {messages.map((msg, idx) => (
          <ChatBubble
            key={`${msg.role}-${idx}`}
            message={msg}
            isStreaming={isStreaming && idx === lastIndex && msg.role === 'assistant'}
            onRetry={
              idx === lastIndex && msg.isError && lastUser && !isStreaming
                ? () => onSend(lastUser.content)
                : undefined
            }
          />
        ))}
      </section>
      {!hasUserMessages && (
        <SuggestedPrompts onSelect={onSend} isDisabled={isStreaming} className="mt-4" />
      )}
    </div>
  );
}
