'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Props = {
  onAdd: (title: string) => Promise<boolean>;
  onClose: () => void;
};

/** Inline "new task" row: field + Add / Cancel; stays open with the text when the save fails. */
export function TaskBoardAddForm({ onAdd, onClose }: Props) {
  const t = useTranslations('Tasks');
  const [title, setTitle] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || isSaving) return;
    setIsSaving(true);
    const isCreated = await onAdd(trimmed);
    setIsSaving(false);
    if (isCreated) onClose();
  };

  return (
    <form
      onSubmit={submit}
      className="mt-4 flex flex-col gap-2 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-4 sm:flex-row"
    >
      <Input
        autoFocus
        aria-label={t('titleLabel')}
        placeholder={t('titlePlaceholder')}
        maxLength={200}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="flex-1"
      />
      <div className="flex gap-2">
        <Button type="submit" loading={isSaving} disabled={!title.trim()}>
          {t('add')}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
