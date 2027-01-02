'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { Card, CardHeader } from './SongPrimitives';
import { assignSongToStudentsAction } from '@/app/actions/repertoire';
import type { StudentPickerOption } from '@/components/users/student-picker/StudentPicker';
import { QaStudents } from '@/components/assignments/list/QuickAssign.Fields';

type Props = {
  songId: string;
  students: StudentPickerOption[];
};

/**
 * Teacher/admin-only "assign this song to N students as homework" widget.
 * Lives in the sidebar with an anchor (`#quick-assign`).
 */
export const QuickAssignCard = ({ songId, students }: Props) => {
  const t = useTranslations('Songs');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('');
  const [goal, setGoal] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (students.length === 0) return null;

  const handleSubmit = async () => {
    if (selectedIds.length === 0) return;
    setIsSubmitting(true);
    const result = await assignSongToStudentsAction({
      song_id: songId,
      student_ids: selectedIds,
      due_date: dueDate || null,
      goal_text: goal || null,
      // A lost connection rejects the call: the form unlocks and keeps what was typed.
    }).catch(() => null);
    setIsSubmitting(false);

    if (!result || 'error' in result) {
      toast.error(t('quickAssignError'));
      return;
    }

    toast.success(t('quickAssignSuccess', { count: result.assignedCount }));
    setSelectedIds([]);
    setDueDate('');
    setGoal('');
  };

  return (
    <Card>
      <div id="quick-assign">
        <CardHeader eyebrow={t('quickAssignEyebrow')} title={t('quickAssignTitle')} />
        <div className="flex flex-col gap-3 px-5 pb-5 md:px-6">
          <div className="rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-3">
            <div className="mb-2 font-mono text-xs uppercase tracking-[.12em] text-[var(--ink-4)]">
              {t('quickAssignToStudents')}
            </div>
            <QaStudents
              students={students}
              selectedIds={selectedIds}
              addLabel={t('quickAssignAddStudent')}
              onAdd={(id) => setSelectedIds((ids) => [...ids, id])}
              onRemove={(id) => setSelectedIds((ids) => ids.filter((x) => x !== id))}
            />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="quick-assign-due-date">{t('quickAssignDueDate')}</Label>
              <Input
                id="quick-assign-due-date"
                type="date"
                data-testid="quick-assign-due-date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="quick-assign-goal">{t('quickAssignGoal')}</Label>
              <Input
                id="quick-assign-goal"
                type="text"
                data-testid="quick-assign-goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder={t('quickAssignGoalPlaceholder')}
              />
            </div>
          </div>
          <Button
            type="button"
            data-testid="quick-assign-submit"
            onClick={handleSubmit}
            loading={isSubmitting}
            disabled={selectedIds.length === 0}
            className="w-full"
          >
            {selectedIds.length === 0
              ? t('quickAssignSubmitEmpty')
              : t('quickAssignSubmit', { count: selectedIds.length })}
          </Button>
        </div>
      </div>
    </Card>
  );
};
