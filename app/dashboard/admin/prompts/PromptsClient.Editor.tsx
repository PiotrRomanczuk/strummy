'use client';

import { useId } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { SaveErrorKind } from './prompts.helpers';

type Props = {
  label: string;
  value: string;
  error: SaveErrorKind | null;
  isSaving: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
};

const ERROR_KEYS = {
  testAccount: 'testAccount',
  forbidden: 'forbidden',
  failed: 'saveError',
} as const;

export const PromptEditor = ({
  label,
  value,
  error,
  isSaving,
  onChange,
  onSave,
  onCancel,
}: Props) => {
  const t = useTranslations('AdminPrompts');
  const fieldId = useId();
  const errorId = `${fieldId}-error`;

  return (
    <div className="mt-3">
      <Label htmlFor={fieldId} className="sr-only">
        {label}
      </Label>
      <Textarea
        id={fieldId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={isSaving}
        aria-invalid={error === 'failed'}
        aria-describedby={error ? errorId : undefined}
        className="h-48 font-mono text-[12.5px] md:text-[12.5px]"
      />
      {error && (
        <div id={errorId} className="mt-2">
          <FormAlert
            type={error === 'testAccount' ? 'info' : 'error'}
            message={t(ERROR_KEYS[error])}
          />
        </div>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={isSaving}>
          {t('cancel')}
        </Button>
        <Button size="sm" onClick={onSave} disabled={isSaving}>
          {isSaving && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isSaving ? t('saving') : t('save')}
        </Button>
      </div>
    </div>
  );
};
