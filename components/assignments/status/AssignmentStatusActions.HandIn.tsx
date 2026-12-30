'use client';

import { useRef, type ReactElement } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';

type Props = {
  /** The "Mark complete" button. */
  trigger: ReactElement;
  /** Saves it; false when it was not saved. */
  onHandIn: () => Promise<boolean>;
  /** Takes the keyboard focus: the button is busy, then gone. */
  onFocusAway: () => void;
  /** Address that keeps this homework open once it is done; set where it is open only by default. */
  pinHref?: string;
};

/** A student cannot take a hand-in back, so one tap asks first and the result is said aloud. */
export const AssignmentHandIn = ({ trigger, onHandIn, onFocusAway, pinHref }: Props) => {
  const t = useTranslations('Assignments');
  const isConfirmed = useRef(false);

  const handIn = async () => {
    isConfirmed.current = true;
    if (await onHandIn()) toast.success(t('handInDone'));
  };

  // Before the answer, not after it: saving already redraws the page, which by
  // default opens the next homework that is still to do. No request, so the
  // question also opens offline.
  const pin = (isOpen: boolean) => {
    if (isOpen && pinHref) window.history.replaceState(null, '', pinHref);
  };

  return (
    <AlertDialog onOpenChange={pin}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          if (!isConfirmed.current) return;
          isConfirmed.current = false;
          event.preventDefault();
          onFocusAway();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t('handInTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('handInDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('handInNotYet')}</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants()}
            data-testid="assignment-hand-in-confirm"
            onClick={handIn}
          >
            {t('handInConfirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
