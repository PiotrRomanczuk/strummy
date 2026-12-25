'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';

import { requestAccountDeletion, cancelAccountDeletion } from '@/app/actions/account';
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
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import { SettingsCard } from './Settings.Card';

type Props = {
  deletionScheduledFor: string | null;
};

// The texts of this card describe what carrying out a request does
// (anonymize_account, migration 20261223170000; OpenProject #1882, D5). They
// are privacy wording: to be read by a GDPR person before they are final, and
// to change together with the function.
export const SettingsDangerZone = ({ deletionScheduledFor }: Props) => {
  const t = useTranslations('Settings');
  const format = useFormatter();
  const [scheduledFor, setScheduledFor] = useState(deletionScheduledFor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setLoading(true);
    setError(null);
    const result = await requestAccountDeletion();
    setLoading(false);

    if ('error' in result && result.error) {
      setError(result.error);
      logger.error('Failed to request account deletion:', result.error);
      return;
    }

    if ('scheduledFor' in result && result.scheduledFor) {
      setScheduledFor(result.scheduledFor);
    }
  };

  const handleCancel = async () => {
    setLoading(true);
    setError(null);
    const result = await cancelAccountDeletion();
    setLoading(false);

    if ('error' in result && result.error) {
      setError(result.error);
      logger.error('Failed to cancel account deletion:', result.error);
      return;
    }

    setScheduledFor(null);
  };

  return (
    <SettingsCard
      eyebrow={t('dangerZoneCardEyebrow')}
      title={t('dangerZoneCardTitle')}
      tone="danger"
    >
      <div className="space-y-3 px-[18px] py-4">
        {scheduledFor ? (
          <>
            <Alert variant="destructive">
              <AlertDescription className="text-[var(--ink-2)]">
                {t('dangerZoneScheduledMessage', {
                  date: format.dateTime(new Date(scheduledFor), { dateStyle: 'long' }),
                })}
              </AlertDescription>
            </Alert>
            <p className="m-0 text-[13px] leading-relaxed text-[var(--ink-3)]">
              {t('dangerZoneWhatHappens')}
            </p>
            <div className="flex justify-end">
              <Button type="button" variant="secondary" onClick={handleCancel} disabled={loading}>
                {loading ? t('dangerZoneCancellingButton') : t('dangerZoneCancelButton')}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <p className="m-0 flex-1 text-[13px] leading-relaxed text-[var(--ink-3)]">
              {t('dangerZoneDescription')}
            </p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive-outline" disabled={loading}>
                  {loading ? t('dangerZoneDeletingButton') : t('dangerZoneDeleteButton')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('dangerZoneDialogTitle')}</AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="grid gap-2">
                      <p>{t('dangerZoneDeleteConfirm')}</p>
                      <p>{t('dangerZoneWhatHappens')}</p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('dangerZoneDialogCancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>
                    {t('dangerZoneDeleteButton')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
        {error && (
          <p role="alert" className="m-0 text-xs text-[var(--danger)]">
            {error}
          </p>
        )}
      </div>
    </SettingsCard>
  );
};
