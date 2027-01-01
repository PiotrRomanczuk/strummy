'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldMessage, Label } from '@/components/ui/label';
import type { DeletionOutcome } from '@/lib/services/account-deletion.types';

import { checklistItems, type ChecklistItem } from './deletion-requests.helpers';
import { useDeletionChecklist } from './useDeletionChecklist';

type RowProps = {
  item: ChecklistItem;
  isChecked: boolean;
  isDisabled: boolean;
  onChange: (isChecked: boolean) => void;
};

const ChecklistRow = ({ item, isChecked, isDisabled, onChange }: RowProps) => {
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
      <Checkbox
        id={id}
        className="mt-0.5"
        checked={isChecked}
        disabled={isDisabled}
        onCheckedChange={(state) => onChange(state === true)}
      />
      <Label htmlFor={id} className="break-all font-normal leading-snug">
        {text}
      </Label>
    </li>
  );
};

type ItemsProps = {
  outcome: DeletionOutcome;
  isSaving: boolean;
  onToggle: (item: ChecklistItem, isChecked: boolean) => void;
  onFinish: () => void;
};

/** The open checklist: the copies to remove, the admin's ticks, and the finish button. */
const ChecklistItems = ({ outcome, isSaving, onToggle, onFinish }: ItemsProps) => {
  const t = useTranslations('DeletionRequests.result');
  const items = checklistItems(outcome.externalCopies);
  const isComplete = items.every((item) => outcome.checkedItems.includes(item.key));
  return (
    <>
      <p className="font-medium">{t('checklistTitle')}</p>
      <p className="font-medium">{t('recurringWarning')}</p>
      <ul className="m-0 grid list-none gap-2 p-0">
        {items.map((item) => (
          <ChecklistRow
            key={item.key}
            item={item}
            isChecked={outcome.checkedItems.includes(item.key)}
            isDisabled={isSaving}
            onChange={(isChecked) => onToggle(item, isChecked)}
          />
        ))}
      </ul>
      <Button
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={!isComplete || isSaving}
        onClick={onFinish}
      >
        {t('finish')}
      </Button>
    </>
  );
};

/**
 * The stored outcome of a carried-out request: who, when, what was
 * cancelled, and the copies outside Strummy with the admin's ticks, saved as
 * they change. Finishing empties the outside ids; the record stays.
 */
export const DeletionRequestsChecklist = ({ initial }: { initial: DeletionOutcome }) => {
  const t = useTranslations('DeletionRequests.result');
  const format = useFormatter();
  const { outcome, isSaving, error, toggle, finish } = useDeletionChecklist(initial);
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  return (
    <div className="grid gap-2" data-testid="deletion-checklist">
      <p>
        {t('carriedOut', {
          hasName: outcome.carriedOutByName ? 'yes' : 'no',
          name: outcome.carriedOutByName ?? '',
          date: date(outcome.carriedOutAt),
        })}
      </p>
      <p>{t('lessonsCancelled', { count: outcome.lessonsCancelled })}</p>
      {outcome.finishedAt ? (
        <p className="font-medium">{t('finished', { date: date(outcome.finishedAt) })}</p>
      ) : (
        <ChecklistItems
          outcome={outcome}
          isSaving={isSaving}
          onToggle={(item, isChecked) => toggle(item.key, isChecked)}
          onFinish={finish}
        />
      )}
      {error && (
        <FieldMessage tone="error" role="alert">
          {t(`checklistErrors.${error}`)}
        </FieldMessage>
      )}
    </div>
  );
};
