'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { endCollaboration } from '@/app/actions/teacher-student-links';

import { Card, CardHeader } from './student-detail.shared';

type Props = { studentId: string };

/** The viewer teaches this student: lets them end the collaboration (#1073). */
export const StudentCollaborationCard = ({ studentId }: Props) => {
  const t = useTranslations('Users');
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const handleEnd = () => {
    setError('');
    startTransition(async () => {
      const result = await endCollaboration({ studentId });
      if (result.error) {
        setError(t('collaborationErrorFallback'));
        setIsConfirming(false);
        return;
      }
      router.push('/dashboard/users');
    });
  };

  return (
    <Card>
      <CardHeader eyebrow={t('collaborationEyebrow')} title={t('collaborationTitle')} />
      <div className="flex flex-col gap-3 px-6 pb-6" data-testid="student-collaboration">
        <p className="text-sm text-[var(--ink-3)]">{t('collaborationBody')}</p>
        {isConfirming ? (
          <ConfirmRow
            isPending={isPending}
            onConfirm={handleEnd}
            onCancel={() => setIsConfirming(false)}
          />
        ) : (
          <div>
            <Button size="sm" variant="outline" onClick={() => setIsConfirming(true)}>
              {t('collaborationEndButton')}
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </Card>
  );
};

type ConfirmRowProps = { isPending: boolean; onConfirm: () => void; onCancel: () => void };

const ConfirmRow = ({ isPending, onConfirm, onCancel }: ConfirmRowProps) => {
  const t = useTranslations('Users');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-[var(--ink-3)]">{t('collaborationConfirmPrompt')}</span>
      <Button size="sm" variant="destructive" disabled={isPending} onClick={onConfirm}>
        {isPending ? t('collaborationEnding') : t('collaborationConfirmButton')}
      </Button>
      <Button size="sm" variant="ghost" disabled={isPending} onClick={onCancel}>
        {t('cancelButton')}
      </Button>
    </div>
  );
};
