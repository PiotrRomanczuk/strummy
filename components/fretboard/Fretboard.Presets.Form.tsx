'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { FretboardPresetsField } from './Fretboard.Presets.Field';

/** Design v2 1f: the name field with its counter, "Cancel" and "Save". The name lives in the parent. */
export const FretboardPresetsForm = ({
  name,
  isPending,
  onChange,
  onSubmit,
  onCancel,
}: {
  name: string;
  isPending: boolean;
  onChange: (name: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) => {
  const t = useTranslations('Fretboard.presets');
  return (
    <form
      className="basis-full rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <FretboardPresetsField value={name} onChange={onChange} />
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button type="submit" size="sm" loading={isPending} disabled={!name.trim()}>
          {t('confirm')}
        </Button>
      </div>
    </form>
  );
};
