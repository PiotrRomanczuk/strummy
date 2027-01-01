'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import * as z from 'zod';

import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { SongRequestFormSchema, type SongRequestFormData } from '@/schemas/SongRequestSchema';
import { submitSongRequest } from '@/app/actions/song-requests';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type FormValues = z.input<typeof SongRequestFormSchema>;
type Field = keyof FormValues;

const ERROR_KEYS: Record<Field, string> = {
  title: 'requestErrTitle',
  artist: 'requestErrArtist',
  url: 'requestErrUrl',
  notes: 'requestErrNotes',
};

const ERROR_TEXT = 'm-0 text-xs text-[var(--danger)]';

export function SongRequestModal({ open, onOpenChange }: Props) {
  const t = useTranslations('Songs');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'sent' | 'failed'>('idle');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(SongRequestFormSchema),
    defaultValues: { title: '', artist: '', url: '', notes: '' },
  });

  const onSubmit = async (values: FormValues) => {
    setIsSubmitting(true);
    setStatus('idle');
    try {
      const result = await submitSongRequest(values as SongRequestFormData);
      if (result.success) reset();
      setStatus(result.success ? 'sent' : 'failed');
    } catch {
      setStatus('failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldError = (field: Field) =>
    errors[field] && (
      <p role="alert" className={ERROR_TEXT}>
        {t(`listV2.${ERROR_KEYS[field]}`)}
      </p>
    );

  // Every way out clears the form, so the next opening asks for a new song.
  const changeOpen = (next: boolean) => {
    if (!next) {
      reset();
      setStatus('idle');
    }
    onOpenChange(next);
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={changeOpen}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{t('requestSongTitle')}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {t('listV2.requestDescription')}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        {status === 'sent' ? (
          <div className="space-y-4 p-4">
            <p
              role="status"
              className="m-0 rounded-lg border border-[var(--success)] p-3 text-sm text-[var(--success)]"
            >
              {t('listV2.requestSuccess')}
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={() => changeOpen(false)}>
                {t('listV2.requestClose')}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 p-4">
            {status === 'failed' && (
              <p
                role="alert"
                className="m-0 rounded-lg border border-[var(--danger)] p-3 text-sm text-[var(--danger)]"
              >
                {t('listV2.requestFailed')}
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="title">{t('requestSongTitleField')} *</Label>
              <Input
                id="title"
                placeholder={t('requestSongTitlePlaceholder')}
                aria-invalid={Boolean(errors.title)}
                {...register('title')}
              />
              {fieldError('title')}
            </div>
            <div className="space-y-2">
              <Label htmlFor="artist">{t('requestSongArtistField')}</Label>
              <Input
                id="artist"
                placeholder={t('requestSongArtistPlaceholder')}
                {...register('artist')}
              />
              {fieldError('artist')}
            </div>
            <div className="space-y-2">
              <Label htmlFor="url">{t('requestSongUrlField')}</Label>
              <Input
                id="url"
                placeholder={t('listV2.requestUrlPlaceholder')}
                aria-invalid={Boolean(errors.url)}
                {...register('url')}
              />
              {fieldError('url')}
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">{t('requestSongNotesField')}</Label>
              <Textarea
                id="notes"
                rows={3}
                placeholder={t('requestSongNotesPlaceholder')}
                {...register('notes')}
              />
              {fieldError('notes')}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => changeOpen(false)}
                disabled={isSubmitting}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" loading={isSubmitting}>
                {isSubmitting ? t('submitting') : t('submit')}
              </Button>
            </div>
          </form>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
