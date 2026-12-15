'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';

interface AIResultFrameProps {
  /** Result text: shown as-is, copied as-is unless `copyText` is given. */
  text: string;
  /** Replaces `text` on the clipboard (e.g. subject + body of an e-mail). */
  copyText?: string;
  /** Header above the frame: who/what/period, stream state, tokens. */
  header?: ReactNode;
  /** Extra actions next to "Kopiuj" (link to history, "Otwórz w poczcie"). */
  actions?: ReactNode;
  /** Text children replace the plain result (e.g. subject + body). */
  children?: ReactNode;
  className?: string;
}

/** The one frame every AI tool result lives in: header, text, "Kopiuj" + actions. */
export function AIResultFrame({
  text,
  copyText,
  header,
  actions,
  children,
  className,
}: AIResultFrameProps) {
  const t = useTranslations('AI');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(copyText ?? text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      logger.error('Failed to copy AI result:', error);
    }
  };

  return (
    <div className={cn('space-y-2', className)} data-testid="ai-result-frame">
      {header}
      <div className="rounded-[10px] border border-[var(--rule)] bg-[var(--paper)] p-3.5 text-[13.5px] leading-relaxed text-[var(--ink)]">
        {children ?? <div className="whitespace-pre-wrap">{text}</div>}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button variant="outline" size="sm" onClick={handleCopy} disabled={!text}>
          {copied ? (
            <Check className="size-4 text-[var(--success)]" />
          ) : (
            <Copy className="size-4" />
          )}
          {copied ? t('emailCopied') : t('emailCopy')}
        </Button>
        {actions}
      </div>
    </div>
  );
}
