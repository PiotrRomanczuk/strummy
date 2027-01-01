'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldMessage, Label } from '@/components/ui/label';
import type { CarryOutError, DeletionRequest } from '@/lib/services/account-deletion.types';

import { isConfirmWord } from './deletion-requests.helpers';

type Props = {
  target: DeletionRequest | null;
  isPending: boolean;
  error: CarryOutError | null;
  onCancel: () => void;
  onConfirm: () => void;
};

const ConfirmField = ({
  typed,
  word,
  error,
  onChange,
}: {
  typed: string;
  word: string;
  error: CarryOutError | null;
  onChange: (value: string) => void;
}) => {
  const t = useTranslations('DeletionRequests');
  const inputId = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={inputId}>{t('confirmTypeLabel', { word })}</Label>
      <Input
        id={inputId}
        value={typed}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      {error && (
        <FieldMessage tone="error" role="alert">
          {t(`errors.${error}`)}
        </FieldMessage>
      )}
    </div>
  );
};

/**
 * The second, explicit step: the request is irreversible, so the button only
 * works after the admin types the confirmation word. A plain Button, not
 * AlertDialogAction, so the dialog stays open while it runs and on an error.
 */
export const DeletionRequestsConfirm = ({
  target,
  isPending,
  error,
  onCancel,
  onConfirm,
}: Props) => {
  const t = useTranslations('DeletionRequests');
  const [typed, setTyped] = useState('');
  const word = t('confirmWord');
  const isReady = isConfirmWord(typed, word) && !isPending;

  return (
    <AlertDialog
      open={target !== null}
      onOpenChange={(isOpen) => {
        // While the call runs, Escape and the overlay do nothing: the dialog
        // and the typed word stay until the answer comes.
        if (!isOpen && !isPending) {
          setTyped('');
          onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('confirmTitle')}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-2">
              <p className="font-medium">{target?.name ?? target?.email}</p>
              <p>{t('confirmBody')}</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ConfirmField typed={typed} word={word} error={error} onChange={setTyped} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('confirmCancel')}</AlertDialogCancel>
          <Button variant="destructive" disabled={!isReady} onClick={onConfirm}>
            {isPending ? t('confirmWorking') : t('confirmSubmit')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
