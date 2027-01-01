'use client';

import { useTranslations } from 'next-intl';
import { CheckCircle2 } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

import { DeletionRequestsChecklist } from './DeletionRequests.Checklist';
import type { OutcomePanel } from './useCarryOutDeletion';

const TITLE = {
  anonymized: 'doneTitle',
  already_anonymized: 'alreadyTitle',
  reopened: 'reopenedTitle',
} as const;

/**
 * Above the list: the outcome right after carrying out a request, after a
 * repeat, or reopened from a done row. Everything shown comes from the stored
 * record, so a reload or a lost response loses nothing.
 */
export const DeletionRequestsResult = ({
  panel,
  onClose,
}: {
  panel: OutcomePanel;
  onClose: () => void;
}) => {
  const t = useTranslations('DeletionRequests.result');
  return (
    <Alert data-testid="deletion-result" className="mb-4">
      <CheckCircle2 aria-hidden="true" />
      <AlertTitle>{t(TITLE[panel.status])}</AlertTitle>
      <AlertDescription>
        {panel.status === 'already_anonymized' && <p>{t('alreadyDone')}</p>}
        {panel.outcome ? (
          <DeletionRequestsChecklist key={panel.outcome.profileId} initial={panel.outcome} />
        ) : (
          <p>{t('noRecord')}</p>
        )}
        <Button variant="secondary" size="sm" className="mt-2" onClick={onClose}>
          {t('close')}
        </Button>
      </AlertDescription>
    </Alert>
  );
};
