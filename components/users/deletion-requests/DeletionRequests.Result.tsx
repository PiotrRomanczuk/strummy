'use client';

import { useTranslations } from 'next-intl';
import { CheckCircle2 } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { CarryOutResult } from '@/lib/services/account-deletion.types';

import { checklistItems, type ChecklistItem } from './deletion-requests.helpers';

const ChecklistRow = ({ item }: { item: ChecklistItem }) => {
  const t = useTranslations('DeletionRequests.result');
  const id = `deletion-copy-${item.key}`;
  const joined = item.values.join(', ');
  const text =
    item.key === 'emails'
      ? t('emails')
      : item.key === 'infakt'
        ? t('infakt', { id: joined })
        : item.key === 'avatar'
          ? t('avatar', { url: joined })
          : t(item.key, { ids: joined });
  return (
    <li className="flex items-start gap-2">
      <Checkbox id={id} className="mt-0.5" />
      <Label htmlFor={id} className="break-all font-normal leading-snug">
        {text}
      </Label>
    </li>
  );
};

/** What the admin sees after carrying out a request: the outcome and the copies left to remove. */
export const DeletionRequestsResult = ({
  outcome,
  onClose,
}: {
  outcome: CarryOutResult;
  onClose: () => void;
}) => {
  const t = useTranslations('DeletionRequests.result');
  return (
    <Alert data-testid="deletion-result" className="mb-4">
      <CheckCircle2 aria-hidden="true" />
      <AlertTitle>{t('doneTitle')}</AlertTitle>
      <AlertDescription>
        {outcome.status === 'already_anonymized' ? (
          <p>{t('alreadyDone')}</p>
        ) : (
          <>
            <p>{t('lessonsCancelled', { count: outcome.lessonsCancelled })}</p>
            <p className="font-medium">{t('checklistTitle')}</p>
            <p className="font-medium">{t('recurringWarning')}</p>
            <ul className="m-0 grid list-none gap-2 p-0">
              {checklistItems(outcome.externalCopies).map((item) => (
                <ChecklistRow key={item.key} item={item} />
              ))}
            </ul>
          </>
        )}
        <Button variant="secondary" size="sm" className="mt-2" onClick={onClose}>
          {t('close')}
        </Button>
      </AlertDescription>
    </Alert>
  );
};
