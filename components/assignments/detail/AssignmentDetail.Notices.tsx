'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { SaveAsTemplateState } from './useSaveAsTemplate';

type Props = {
  template: SaveAsTemplateState;
  onRetry: () => void;
  cancelError: string;
};

/** Outcome of "Save as template" (link or retry) and of a failed cancel. */
export const AssignmentDetailNotices = ({ template, onRetry, cancelError }: Props) => {
  const t = useTranslations('Assignments');

  return (
    <>
      {template.kind === 'saved' && (
        <Alert className="border-success text-success">
          <div className="col-start-2 text-sm">
            {t('detailTemplateSaved')}{' '}
            <Link
              href={`/dashboard/assignments/templates/${template.templateId}`}
              className="font-medium text-gold-ink underline-offset-4 hover:underline"
            >
              {t('detailTemplateView')}
            </Link>
          </div>
        </Alert>
      )}
      {template.kind === 'error' && (
        <Alert variant="destructive" className="border-destructive">
          <div className="col-start-2 flex items-center justify-between gap-3 text-sm">
            <span>{t('detailTemplateFailed')}</span>
            <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
              {t('detailRetryButton')}
            </Button>
          </div>
        </Alert>
      )}
      {cancelError && (
        <Alert variant="destructive" className="border-destructive">
          <div className="col-start-2 text-sm">{cancelError}</div>
        </Alert>
      )}
    </>
  );
};
