'use client';

import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FormAvatar } from '@/components/shared/FormAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { StudentOption } from '@/lib/services/lesson-form-data';

/** Mono micro-label above a control, used throughout the Quick assign card. */
export const QaField = ({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-1.5">
    <Label variant="field" htmlFor={htmlFor}>
      {label}
    </Label>
    {children}
  </div>
);

/** Chosen students as removable chips, plus a "+ Add" picker (a Select that never holds a value). */
export const QaStudents = ({
  students,
  selectedIds,
  addLabel,
  onAdd,
  onRemove,
}: {
  students: StudentOption[];
  selectedIds: string[];
  addLabel: string;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) => {
  const t = useTranslations('Assignments');
  const open = students.filter((s) => !selectedIds.includes(s.id));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {students
        .filter((s) => selectedIds.includes(s.id))
        .map((s) => (
          <Badge key={s.id} variant="outline" className="gap-1.5 py-1 pr-1 pl-1">
            <FormAvatar name={s.name} email={s.email} color={s.color} size={18} />
            {(s.name ?? s.email ?? '').split(/\s+/)[0]}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-5 rounded-full"
              aria-label={t('quickAssignRemove', { name: s.name ?? s.email ?? '' })}
              onClick={() => onRemove(s.id)}
            >
              <X aria-hidden="true" />
            </Button>
          </Badge>
        ))}
      <Select value="" onValueChange={(id) => id && onAdd(id)}>
        <SelectTrigger
          id="quick-assign-student"
          size="sm"
          aria-label={addLabel}
          data-testid="quick-assign-add-student"
        >
          <SelectValue placeholder={addLabel} />
        </SelectTrigger>
        <SelectContent>
          {open.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name ?? s.email}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
