'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { submitAIFeedback } from '@/app/actions/ai-feedback';
import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';

/** "Pomocne / Niepomocne" writing ai_messages.is_helpful; needs the persisted message id. */
export function FeedbackButtons({ messageId }: { messageId: string }) {
  const t = useTranslations('AI');
  const [submitted, setSubmitted] = useState<boolean | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleFeedback = async (isHelpful: boolean) => {
    if (isPending || submitted !== null) return;
    setIsPending(true);
    try {
      const result = await submitAIFeedback(messageId, isHelpful);
      if (result.success) setSubmitted(isHelpful);
    } catch (err) {
      logger.error('[ChatBubble] submitAIFeedback error:', err);
    } finally {
      setIsPending(false);
    }
  };

  if (submitted !== null) {
    return (
      <span className="text-[12px] text-[var(--success)]" data-testid="ai-feedback-thanks">
        {t('chatBubbleFeedbackThanks')}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1" data-testid="ai-feedback-buttons">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t('chatBubbleFeedbackHelpfulAriaLabel')}
        onClick={() => handleFeedback(true)}
        disabled={isPending}
      >
        {t('chatFeedbackHelpful')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t('chatBubbleFeedbackNotHelpfulAriaLabel')}
        onClick={() => handleFeedback(false)}
        disabled={isPending}
      >
        {t('chatFeedbackNotHelpful')}
      </Button>
    </div>
  );
}

/** "Kopiuj" for one reply. */
export function CopyReplyButton({ text }: { text: string }) {
  const t = useTranslations('AI');
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      logger.error('[ChatBubble] copy error:', err);
    }
  };

  return (
    <Button type="button" variant="ghost" size="sm" onClick={copy}>
      {copied ? t('emailCopied') : t('emailCopy')}
    </Button>
  );
}
