'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { saveAssignmentAsTemplate } from '@/app/actions/assignment-templates';
import { Button } from '@/components/ui/button';

/** Teacher/admin action on assignment detail — copies this assignment into a reusable template. */
export const SaveAsTemplateButton = ({ assignmentId }: { assignmentId: string }) => {
  const t = useTranslations('Assignments');
  const [isPending, startTransition] = useTransition();
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  if (templateId) {
    return (
      <Button asChild variant="link" size="sm">
        <Link href={`/dashboard/assignments/templates/${templateId}`}>
          {t('detailSavedViewTemplateLink')}
        </Link>
      </Button>
    );
  }

  const handleClick = () => {
    if (isPending) return;
    setHasError(false);
    startTransition(async () => {
      const result = await saveAssignmentAsTemplate(assignmentId).catch(() => null);
      if (!result || 'error' in result) setHasError(true);
      else setTemplateId(result.templateId);
    });
  };

  return (
    <Button
      type="button"
      variant={hasError ? 'destructive-outline' : 'ghost'}
      size="sm"
      onClick={handleClick}
      disabled={isPending}
    >
      {isPending
        ? t('createFormSavingButton')
        : hasError
          ? t('detailRetrySaveButton')
          : t('detailSaveAsTemplateButton')}
    </Button>
  );
};
