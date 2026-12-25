'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { resolveConflict } from '@/app/actions/calendar-conflicts';
import { Button } from '@/components/ui/button';

import { formatDetectedAt } from './conflict-format.helpers';
import { ConflictFields } from './ConflictFields';

export interface Conflict {
  id: string;
  lesson_id: string;
  conflict_data: {
    remote_title?: string;
    remote_scheduled_at?: string;
    remote_notes?: string;
    remote_updated?: string;
  };
  created_at: string;
  lesson?: {
    title: string;
    scheduled_at: string;
    notes?: string | null;
    updated_at: string;
  };
}

type Resolution = 'use_local' | 'use_remote';

const CARD = 'overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]';

/** One conflict: field table, two equal choices, error under the buttons; greyed out once resolved. */
export function ConflictCard({
  conflict,
  onResolved,
}: {
  conflict: Conflict;
  onResolved: (id: string) => void;
}) {
  const t = useTranslations('Calendar');
  const [isPending, startTransition] = useTransition();
  const [resolvedWith, setResolvedWith] = useState<Resolution | null>(null);
  const [error, setError] = useState<string | null>(null);
  const local = conflict.lesson;
  const remote = conflict.conflict_data;
  const title = local?.title ?? remote.remote_title ?? t('conflictUntitledLesson');

  const resolve = (resolution: Resolution) => {
    setError(null);
    startTransition(async () => {
      const result = await resolveConflict(conflict.id, resolution);
      if (!result.success) {
        setError(t('conflictResolveFailed'));
        return;
      }
      setResolvedWith(resolution);
      onResolved(conflict.id);
    });
  };

  if (resolvedWith) {
    return (
      <div className={`${CARD} opacity-60`} data-testid="conflict-resolved">
        <div className="px-4 py-3.5">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--ink)]">{title}</h2>
          <p className="m-0 mt-0.5 text-[13px] text-[var(--success)]">
            <span aria-hidden="true">✓ </span>
            {resolvedWith === 'use_local' ? t('resolvedKeptLocal') : t('resolvedKeptGoogle')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={CARD} data-testid="conflict-card">
      <div className="px-4 py-3.5">
        <h2 className="m-0 text-[15px] font-semibold text-[var(--ink)]">{title}</h2>
        <p className="m-0 mt-0.5 text-[13px] text-[var(--ink-3)]">
          {t('conflictDetected', { date: formatDetectedAt(conflict.created_at) })}
        </p>
      </div>
      <ConflictFields conflict={conflict} />
      <div className="flex flex-col gap-2 border-t border-[var(--rule)] p-4 md:flex-row">
        <Button
          variant="outline"
          className="flex-1"
          disabled={isPending}
          onClick={() => resolve('use_local')}
        >
          {t('keepLocalButton')}
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={isPending}
          onClick={() => resolve('use_remote')}
        >
          {t('useGoogleButton')}
        </Button>
      </div>
      {error && (
        <p role="alert" className="m-0 px-4 pb-3.5 text-[13px] text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
