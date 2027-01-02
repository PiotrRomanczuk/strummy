import { useTranslations } from 'next-intl';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { AtRisk } from './useLeaveGuard';

type Props = { isOpen: boolean; atRisk: AtRisk; onStay: () => void; onLeave: () => void };

export function ChordQuizLeaveDialog({ isOpen, atRisk, onStay, onLeave }: Props) {
  const t = useTranslations('Skills');
  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && onStay()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('leaveTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {atRisk === 'result' ? t('leaveUnsavedResult') : t('leaveRound')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('leaveStay')}</AlertDialogCancel>
          <AlertDialogAction onClick={onLeave}>{t('leaveConfirm')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
