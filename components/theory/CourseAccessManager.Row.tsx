'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { StudentProgress } from './theory-progress.helpers';
import type { CourseAccessRecord } from './theory.types';

interface CourseAccessRowProps {
  record: CourseAccessRecord;
  name: string;
  progress: StudentProgress;
  isUnlocking: boolean;
  onUnlock: () => void;
  isConfirming: boolean;
  isBusy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

/** One student with access: chapter progress with "Unlock next"; "Revoke" asks "Revoke? Yes / Cancel" in the row itself. */
export function CourseAccessRow({
  record,
  name,
  progress,
  isUnlocking,
  onUnlock,
  isConfirming,
  isBusy,
  onAsk,
  onCancel,
  onConfirm,
}: CourseAccessRowProps) {
  return (
    <li className="border-t border-border py-2.5 first:border-t-0">
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-medium text-muted-foreground"
        >
          {initials(name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{name}</p>
          {record.user?.email && (
            <p className="truncate font-mono text-xs text-muted-foreground">{record.user.email}</p>
          )}
        </div>
        <RowRevoke
          name={name}
          isConfirming={isConfirming}
          isBusy={isBusy}
          onAsk={onAsk}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      </div>
      <RowProgress name={name} progress={progress} isUnlocking={isUnlocking} onUnlock={onUnlock} />
    </li>
  );
}

/** Finished / open chapters of one student, with "Unlock next" while a chapter is still closed. */
function RowProgress({
  name,
  progress,
  isUnlocking,
  onUnlock,
}: Pick<CourseAccessRowProps, 'name' | 'progress' | 'isUnlocking' | 'onUnlock'>) {
  const t = useTranslations('Theory');
  if (progress.total === 0) return null;
  return (
    <div className="mt-1.5 space-y-1.5 pl-11">
      <p className="text-xs text-muted-foreground">
        {t('accessProgress', {
          done: progress.done,
          total: progress.total,
          open: progress.openUpTo,
        })}
        {progress.openedByTeacher > 0 && (
          <span className="ml-1 font-mono text-gold-ink">
            {t('accessOpenedByTeacher', { count: progress.openedByTeacher })}
          </span>
        )}
      </p>
      {progress.canUnlock && (
        <Button
          size="sm"
          variant="outline"
          loading={isUnlocking}
          aria-label={t('accessUnlockLabel', { name })}
          onClick={onUnlock}
        >
          {t('accessUnlockNext')}
        </Button>
      )}
    </div>
  );
}

function RowRevoke({
  name,
  isConfirming,
  isBusy,
  onAsk,
  onCancel,
  onConfirm,
}: Omit<CourseAccessRowProps, 'record' | 'progress' | 'isUnlocking' | 'onUnlock'>) {
  const t = useTranslations('Theory');
  return isConfirming ? (
    <div className="flex shrink-0 items-center gap-1.5">
      <span className="text-sm">{t('accessManagerRevokeConfirm')}</span>
      <Button size="sm" variant="destructive" loading={isBusy} onClick={onConfirm}>
        {t('accessManagerRevokeYes')}
      </Button>
      <Button size="sm" variant="ghost" disabled={isBusy} onClick={onCancel}>
        {t('accessManagerRevokeCancel')}
      </Button>
    </div>
  ) : (
    <Button
      size="sm"
      variant="ghost"
      aria-label={t('accessManagerRevokeLabel', { name })}
      onClick={onAsk}
    >
      {t('accessManagerRevokeButton')}
    </Button>
  );
}
