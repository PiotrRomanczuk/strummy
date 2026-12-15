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

export interface AIStudent {
  id: string;
  full_name: string | null;
  email: string;
}

interface AIStudentSelectProps {
  students: AIStudent[];
  value: string;
  onChange: (id: string) => void;
}

/** "Uczeń" picker shared by the AI tools. */
export function AIStudentSelect({ students, value, onChange }: AIStudentSelectProps) {
  const t = useTranslations('AI');
  return (
    <div className="space-y-2">
      <Label>{t('fieldStudent')}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={t('fieldStudent')} className="w-full">
          <SelectValue placeholder={t('fieldStudentPlaceholder')} />
        </SelectTrigger>
        <SelectContent>
          {students.map((student) => (
            <SelectItem key={student.id} value={student.id}>
              {student.full_name || student.email}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
