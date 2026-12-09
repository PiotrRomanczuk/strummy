'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { CourseAccessRecord } from './theory.types';

interface CourseAccessRowProps {
  record: CourseAccessRecord;
  name: string;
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

/** One student with access; "Revoke" asks "Revoke? Yes / Cancel" in the row itself. */
export function CourseAccessRow({
  record,
  name,
  isConfirming,
  isBusy,
  onAsk,
  onCancel,
  onConfirm,
}: CourseAccessRowProps) {
  const t = useTranslations('Theory');

  return (
    <li className="flex items-center gap-3 border-t border-border py-2.5 first:border-t-0">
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
      {isConfirming ? (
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
      )}
    </li>
  );
}
