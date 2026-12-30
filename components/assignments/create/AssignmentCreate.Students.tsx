'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { StudentPillPicker } from '@/components/shared/student-pill-picker';
import { Button } from '@/components/ui/button';
import { FieldMessage, Label } from '@/components/ui/label';
import type { StudentOption } from '@/lib/services/lesson-form-data';

type Props = {
  students: StudentOption[];
  selectedIds: string[];
  /** The form was opened for one student: the others wait behind a button. */
  isPreselected: boolean;
  error?: string;
  onToggle: (id: string) => void;
};

/** Who gets the homework. */
export const AssignmentCreateStudents = (props: Props) => {
  const { students, selectedIds, error } = props;
  const t = useTranslations('Assignments');
  const [isListOpen, setIsListOpen] = useState(!props.isPreselected);
  const listRef = useRef<HTMLDivElement>(null);
  const shown = isListOpen ? students : students.filter((stu) => selectedIds.includes(stu.id));

  return (
    <div>
      <Label asChild>
        <span>{t('createFormStudentLabel')}</span>
      </Label>
      <div ref={listRef} id="assignment-student" tabIndex={-1} className="mt-2 outline-none">
        <StudentPillPicker
          students={shown}
          labelAmong={students}
          selectedIds={selectedIds}
          onToggle={(id) => {
            // Taking the only student off must leave somebody to choose from.
            setIsListOpen(true);
            props.onToggle(id);
          }}
          label={t('createFormStudentLabel')}
          searchPlaceholder={t('createFormFindStudent')}
        />
      </div>
      {!isListOpen && students.length > shown.length && (
        <Button
          type="button"
          variant="link"
          className="h-11 px-0"
          onClick={() => {
            setIsListOpen(true);
            // The button goes away; the keyboard goes on from the list.
            listRef.current?.focus();
          }}
        >
          {t('createFormMoreStudents')}
        </Button>
      )}
      <FieldMessage tone={error ? 'error' : 'hint'} className="empty:mt-0" role="alert">
        {error ??
          (selectedIds.length > 1 && t('createFormSelectedCount', { count: selectedIds.length }))}
      </FieldMessage>
    </div>
  );
};
