'use client';

import { useTranslations } from 'next-intl';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

import { MAX_NOTES } from './practice-form.helpers';

type Props = { value: string; onChange: (value: string) => void };

/** Notes field with a live 0/500 counter. */
export function PracticeLogFormNotes({ value, onChange }: Props) {
  const t = useTranslations('Practice');

  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor="practice-notes">
          {t('notesLabel')}{' '}
          <span className="font-normal text-muted-foreground">{t('optionalLabel')}</span>
        </Label>
        <span className="font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
          {t('notesCounter', { count: value.length })}
        </span>
      </div>
      <Textarea
        id="practice-notes"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_NOTES}
        rows={3}
        placeholder={t('notesPlaceholder')}
        className="min-h-16"
      />
    </div>
  );
}
