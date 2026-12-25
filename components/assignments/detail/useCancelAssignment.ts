'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { updateAssignmentStatusAction } from '@/app/actions/assignment-status';

/** Cancel dialog state and the confirm step: a refused change shows the action's coded error. */
export function useCancelAssignment(assignmentId: string) {
  const t = useTranslations('Assignments');
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    setError('');
    const result = await updateAssignmentStatusAction(assignmentId, 'cancelled').catch(() => null);
    if (!result || 'error' in result) {
      setError(t(`actionErrors.${result?.error ?? 'failed'}`));
      return;
    }
    router.refresh();
  };

  return { isOpen, setIsOpen, error, confirm };
}
