'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { CourseAccessRow } from './CourseAccessManager.Row';
import { useChapterUnlock } from './useChapterUnlock';
import { displayName, useCourseAccess } from './useCourseAccess';
import { emptyProgress, type StudentProgress } from './theory-progress.helpers';
import type { CourseAccessRecord, CourseAccessStudent } from './theory.types';

interface CourseAccessManagerProps {
  courseId: string;
  accessList: CourseAccessRecord[];
  students: CourseAccessStudent[];
  /** Chapter progress by profile id; a student with no row yet has the first chapter open. */
  progress?: Record<string, StudentProgress>;
  /** Published chapters of the course. */
  chapterCount?: number;
}

/** "Student access" card (design v2 2a): list, in-row revoke confirmation, grant, always a visible result. */
export function CourseAccessManager({
  courseId,
  accessList,
  students,
  progress = {},
  chapterCount = 0,
}: CourseAccessManagerProps) {
  const t = useTranslations('Theory');
  const a = useCourseAccess(courseId, accessList, students);
  const u = useChapterUnlock(courseId, a.setNotice);
  const nameOf = (record: CourseAccessRecord) =>
    record.user ? displayName(record.user) : t('accessManagerUnknownName');
  const selectId = `grant-${courseId}`;

  return (
    <Card className="gap-4 self-start">
      <CardHeader>
        <CardTitle className="font-serif text-lg font-normal">{t('accessManagerTitle')}</CardTitle>
        <CardDescription>{t('accessManagerHint')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {accessList.length > 0 ? (
          <ul>
            {accessList.map((record) => (
              <CourseAccessRow
                key={record.id}
                record={record}
                name={nameOf(record)}
                progress={progress[record.profile_id] ?? emptyProgress(chapterCount)}
                isUnlocking={u.unlockingId === record.profile_id}
                onUnlock={() => u.unlock(record.profile_id, nameOf(record))}
                isConfirming={a.confirmingId === record.profile_id}
                isBusy={a.revokingId === record.profile_id}
                onAsk={() => a.setConfirmingId(record.profile_id)}
                onCancel={() => a.setConfirmingId(null)}
                onConfirm={() => a.revoke(record)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t('accessManagerEmptyState')}</p>
        )}

        {a.available.length > 0 ? (
          <div className="space-y-1.5">
            <Label htmlFor={selectId} variant="field">
              {t('accessManagerGrantLabel')}
            </Label>
            <div className="flex gap-2">
              <Select value={a.selectedId} onValueChange={a.setSelectedId}>
                <SelectTrigger id={selectId} className="min-w-0 flex-1">
                  <SelectValue placeholder={t('accessManagerSelectPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {a.available.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {displayName(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button disabled={!a.selectedId} loading={a.isGranting} onClick={a.grant}>
                {t('accessManagerGrantAction')}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t(students.length === 0 ? 'accessManagerNoOwnStudents' : 'accessManagerNoStudents')}
          </p>
        )}

        <div role="status" aria-live="polite">
          {a.notice && (
            <p
              className={cn(
                'text-[13px]',
                a.notice.tone === 'ok' ? 'text-success' : 'text-destructive'
              )}
            >
              {a.notice.text}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
