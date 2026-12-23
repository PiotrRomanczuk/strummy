'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { AssignableTeacher } from '@/lib/services/teacher-student-assign';

import { OvRow } from '../overview/StudentDetail.OverviewCard';

type Props = {
  teachers: AssignableTeacher[];
  isPending: boolean;
  /** `onDone` runs when the action succeeded; on a refusal the choice stays. */
  onAssign: (teacherId: string, onDone: () => void) => void;
};

/** Teacher picker + "Assign": stacked on a phone, one line from `sm` up. */
export const AssignTeacherRow = ({ teachers, isPending, onAssign }: Props) => {
  const t = useTranslations('Users');
  const pickerId = useId();
  const [teacherId, setTeacherId] = useState('');

  return (
    <OvRow className="flex-col items-stretch gap-2 sm:flex-row sm:items-end">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Label htmlFor={pickerId}>{t('collaborationAdminPickerLabel')}</Label>
        <Select value={teacherId} onValueChange={setTeacherId} disabled={isPending}>
          <SelectTrigger id={pickerId} className="w-full">
            <SelectValue placeholder={t('collaborationAdminPickerPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {teachers.map((teacher) => (
              <SelectItem key={teacher.id} value={teacher.id}>
                {teacher.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button
        className="w-full sm:w-auto"
        disabled={!teacherId || isPending}
        loading={isPending}
        onClick={() => {
          onAssign(teacherId, () => setTeacherId(''));
        }}
      >
        {t('collaborationAdminAssign')}
      </Button>
    </OvRow>
  );
};
