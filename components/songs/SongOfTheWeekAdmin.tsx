'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import * as z from 'zod';
import { SetSongOfTheWeekSchema, type SetSongOfTheWeekInput } from '@/schemas/SongOfTheWeekSchema';
import { setSongOfTheWeek } from '@/app/actions/song-of-the-week';

interface Props {
  songId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The "Set as song of the week" dialog; opened from the song header's "More" menu. */
export function SongOfTheWeekAdmin({ songId, open, onOpenChange: setOpen }: Props) {
  const t = useTranslations('Songs');
  const d = useTranslations('Songs.detailPage');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.input<typeof SetSongOfTheWeekSchema>>({
    resolver: zodResolver(SetSongOfTheWeekSchema),
    defaultValues: {
      song_id: songId,
      teacher_message: '',
      active_until: '',
    },
  });

  const onSubmit = async (data: z.input<typeof SetSongOfTheWeekSchema>) => {
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await setSongOfTheWeek(data as SetSongOfTheWeekInput);
      if ('success' in result) {
        reset();
        setOpen(false);
      } else {
        setError(result.error || d('sotwError'));
      }
    } catch {
      setError(d('sotwError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(newOpen) => {
          if (!newOpen) {
            reset();
            setError(null);
          }
          setOpen(newOpen);
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>{t('setSongOfTheWeekTitle')}</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-4">
            {error && (
              <div
                role="alert"
                className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
              >
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="teacher_message">{t('sotwTeacherMessage')}</Label>
              <Textarea
                id="teacher_message"
                placeholder={t('sotwTeacherMessagePlaceholder')}
                {...register('teacher_message')}
                rows={3}
              />
              {errors.teacher_message && (
                <p className="text-xs text-destructive">
                  {errors.teacher_message?.message as string}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="active_until">{t('sotwActiveUntil')}</Label>
              <Input id="active_until" type="date" {...register('active_until')} />
              {errors.active_until && (
                <p className="text-xs text-destructive">{errors.active_until?.message as string}</p>
              )}
            </div>

            <div className="pt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={isSubmitting}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('saving') : t('save')}
              </Button>
            </div>
          </form>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
