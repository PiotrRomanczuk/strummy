'use client';

import { useTranslations } from 'next-intl';

import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DAILY_TARGET_OPTIONS } from '@/schemas/AssignmentSchema';

/** Radix Select cannot hold an empty value, so "no daily target" gets a token. */
const NO_TARGET = 'none';

type Props = { value: number | null; onChange: (minutes: number | null) => void };

/** Minutes a day; hidden with the other extras (`SHOW_ASSIGNMENT_EXTRAS`). */
export const AssignmentCreateDailyTarget = ({ value, onChange }: Props) => {
  const t = useTranslations('Assignments');
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="assignment-daily-target">{t('createFormDailyTargetLabel')}</Label>
      <Select
        value={value ? String(value) : NO_TARGET}
        onValueChange={(v) => onChange(v === NO_TARGET ? null : Number(v))}
      >
        <SelectTrigger id="assignment-daily-target" className="w-full sm:w-60">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TARGET}>{t('createFormNoTargetOption')}</SelectItem>
          {DAILY_TARGET_OPTIONS.map((m) => (
            <SelectItem key={m} value={String(m)}>
              {t('createFormMinPerDay', { minutes: m })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
