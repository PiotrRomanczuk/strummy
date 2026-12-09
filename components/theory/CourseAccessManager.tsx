'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { CourseAccessRow } from './CourseAccessManager.Row';
import { displayName, useCourseAccess } from './useCourseAccess';
import type { CourseAccessRecord, CourseAccessStudent } from './theory.types';

interface CourseAccessManagerProps {
  courseId: string;
  accessList: CourseAccessRecord[];
  students: CourseAccessStudent[];
}

/** "Student access" card (design v2 2a): list, in-row revoke confirmation, grant, always a visible result. */
export function CourseAccessManager({ courseId, accessList, students }: CourseAccessManagerProps) {
  const t = useTranslations('Theory');
  const a = useCourseAccess(courseId, accessList, students);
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
                name={record.user ? displayName(record.user) : t('accessManagerUnknownName')}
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
              <select
                id={selectId}
                value={a.selectedId}
                onChange={(e) => a.setSelectedId(e.target.value)}
                className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 max-md:h-11"
              >
                <option value="">{t('accessManagerSelectPlaceholder')}</option>
                {a.available.map((s) => (
                  <option key={s.id} value={s.id}>
                    {displayName(s)}
                  </option>
                ))}
              </select>
              <Button disabled={!a.selectedId} loading={a.isGranting} onClick={a.grant}>
                {t('accessManagerGrantAction')}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('accessManagerNoStudents')}</p>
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
