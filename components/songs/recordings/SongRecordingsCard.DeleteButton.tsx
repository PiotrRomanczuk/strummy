'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { deleteSongRecording } from '@/app/actions/song-recordings';
import { Button } from '@/components/ui/button';

type Props = { recordingId: string; name: string };

/** Removes a link after a confirmation in the row. The video itself stays on YouTube or TikTok, and the row says so. */
export const SongRecordingDeleteButton = ({ recordingId, name }: Props) => {
  const t = useTranslations('SongRecordings');
  const router = useRouter();
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy' | 'failed'>('idle');

  // The pressed button is replaced by another one: without this the focus falls back to the top of the page.
  const deleteRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const isOpen = step !== 'idle';
  useEffect(() => {
    if (isOpen !== wasOpen.current) (isOpen ? cancelRef : deleteRef).current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);

  const remove = async () => {
    setStep('busy');
    const result = await deleteSongRecording(recordingId).catch(() => ({
      error: 'failed' as const,
    }));
    if ('error' in result) return setStep('failed');
    router.refresh();
  };

  if (step === 'idle')
    return (
      <Button
        ref={deleteRef}
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t('deleteNamed', { name })}
        onClick={() => setStep('confirm')}
      >
        {t('delete')}
      </Button>
    );
  return (
    <div
      role="group"
      aria-label={t('confirmPrompt')}
      className="flex w-full flex-wrap items-center gap-2 pt-1"
    >
      <span className="text-[13px] text-[var(--ink-2)]">{t('confirmPrompt')}</span>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        loading={step === 'busy'}
        onClick={remove}
      >
        {t('delete')}
      </Button>
      <Button
        ref={cancelRef}
        type="button"
        variant="ghost"
        size="sm"
        disabled={step === 'busy'}
        onClick={() => setStep('idle')}
      >
        {t('cancel')}
      </Button>
      {step === 'failed' && (
        <span role="alert" className="w-full text-[12.5px] text-[var(--danger)]">
          {t('deleteFailed')}
        </span>
      )}
    </div>
  );
};
