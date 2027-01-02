'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Mail } from 'lucide-react';
import { AIResultFrame } from '@/components/ai/AIResultFrame';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { EmailDraft } from '@/lib/ai/parse-email-draft';

interface Props {
  draft: EmailDraft;
  onChange: (draft: EmailDraft) => void;
  /** The student's address; without one there is nothing to open in the mail app. */
  email: string | undefined;
  isStreaming: boolean;
}

/** The generated draft, editable before it is copied or opened in the mail app. */
export function EmailDraftResult({ draft, onChange, email, isStreaming }: Props) {
  const t = useTranslations('AI');
  const id = useId();
  const { subject, body } = draft;

  const openInMail = () => {
    const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(`mailto:${email}?${query}`);
  };

  return (
    <AIResultFrame
      text={body}
      copyText={`${t('emailSubject')} ${subject}\n\n${body}`}
      actions={
        email ? (
          <Button variant="outline" size="sm" onClick={openInMail} disabled={isStreaming}>
            <Mail className="size-4" />
            {t('emailOpenInMail')}
          </Button>
        ) : null
      }
    >
      <div className="space-y-2">
        <Label htmlFor={`${id}-subject`}>{t('emailSubject')}</Label>
        <Input
          id={`${id}-subject`}
          value={subject}
          readOnly={isStreaming}
          onChange={(e) => onChange({ subject: e.target.value, body })}
        />
        {!subject && !isStreaming && <p className="text-[var(--ink-3)]">{t('emailNoSubject')}</p>}
        <Label htmlFor={`${id}-body`}>{t('emailBody')}</Label>
        <Textarea
          id={`${id}-body`}
          rows={10}
          value={body}
          readOnly={isStreaming}
          onChange={(e) => onChange({ subject, body: e.target.value })}
        />
      </div>
    </AIResultFrame>
  );
}
