'use client';

import { useId } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SettingsCard } from './Settings.Card';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isCreating: boolean;
}

export function ApiKeyManagerCreateForm({ value, onChange, onSubmit, isCreating }: Props) {
  const t = useTranslations('Settings');
  const id = useId();

  return (
    <SettingsCard title={t('apiKeysCreateSectionTitle')}>
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-3 px-[18px] py-3.5 sm:flex-row sm:items-end"
      >
        <div className="grid flex-1 gap-1.5">
          <Label htmlFor={id} className="text-[13px] text-[var(--ink-2)]">
            {t('apiKeysNameLabel')}
          </Label>
          <Input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={t('apiKeysNamePlaceholder')}
            disabled={isCreating}
          />
        </div>
        <Button type="submit" disabled={isCreating}>
          {isCreating && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isCreating ? t('apiKeysCreatingButton') : t('apiKeysCreateButton')}
        </Button>
      </form>
    </SettingsCard>
  );
}
