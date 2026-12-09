'use client';

import { useState, useCallback, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (message: string) => void;
  isDisabled?: boolean;
  className?: string;
}

export function ChatInput({ onSend, isDisabled, className }: ChatInputProps) {
  const t = useTranslations('AI');
  const [value, setValue] = useState('');

  const handleSend = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || isDisabled) return;
    onSend(trimmed);
    setValue('');
  }, [value, isDisabled, onSend]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  return (
    <footer
      className={cn(
        'flex items-center gap-2 border-t border-[var(--rule)] bg-[var(--paper)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        className
      )}
    >
      <input
        type="text"
        data-testid="ai-assistant-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t('chatInputPlaceholder')}
        aria-label={t('chatInputPlaceholder')}
        disabled={isDisabled}
        className="h-11 min-w-0 grow rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3.5 text-sm text-[var(--ink)] outline-none transition-shadow placeholder:text-[var(--ink-4)] focus-visible:ring-2 focus-visible:ring-[var(--gold)] disabled:opacity-50"
      />
      <Button
        type="button"
        data-testid="ai-assistant-send"
        onClick={handleSend}
        disabled={isDisabled || value.trim().length === 0}
        aria-label={t('chatInputSendAriaLabel')}
        className="h-11"
      >
        <Send className="size-4 sm:hidden" />
        <span className="max-sm:sr-only">{t('chatSend')}</span>
      </Button>
    </footer>
  );
}
