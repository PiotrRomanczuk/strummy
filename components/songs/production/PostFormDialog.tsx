'use client';

import { useTranslations } from 'next-intl';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { ContentPost } from '@/types/ContentPost';
import HashtagSetPicker from './HashtagSetPicker';
import { PostFormSelects } from './PostFormDialog.Selects';
import { usePostForm } from './usePostForm';

interface Props {
  songId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post?: ContentPost | null;
}

export default function PostFormDialog({ songId, open, onOpenChange, post }: Props) {
  const t = useTranslations('Songs');
  const { values, set, save, pending } = usePostForm(songId, post ?? null, () =>
    onOpenChange(false)
  );
  const isEdit = !!post;

  // A post with no date and no content is meaningless — the form used to accept
  // a completely empty submission and create a blank row.
  const hasContent = [values.hook, values.caption, values.externalUrl].some((v) => v.trim());
  const validationError = !values.scheduledAt
    ? t('productionValidationMissingDate')
    : !hasContent
      ? t('productionValidationMissingContent')
      : null;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validationError) save();
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="max-w-lg">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {isEdit ? t('productionEditPostTitle') : t('productionSchedulePostButton')}
          </ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <form onSubmit={onSubmit} className="space-y-4 px-1 pb-4">
          <PostFormSelects
            platform={values.platform}
            status={values.status}
            onPlatformChange={(v) => set('platform', v)}
            onStatusChange={(v) => set('status', v)}
          />

          <div className="space-y-1">
            <Label>{t('productionScheduledAtLabel')}</Label>
            <Input
              type="datetime-local"
              value={values.scheduledAt}
              onChange={(e) => set('scheduledAt', e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label>{t('productionHookLabel')}</Label>
            <Input
              value={values.hook}
              onChange={(e) => set('hook', e.target.value)}
              maxLength={280}
            />
          </div>

          <div className="space-y-1">
            <Label>{t('productionCaptionLabel')}</Label>
            <Textarea
              value={values.caption}
              onChange={(e) => set('caption', e.target.value)}
              rows={3}
              maxLength={2200}
            />
          </div>

          <div className="space-y-1">
            <Label>{t('productionHashtagSetsLabel')}</Label>
            <HashtagSetPicker selectedIds={values.setIds} onChange={(v) => set('setIds', v)} />
          </div>

          <div className="space-y-1">
            <Label>{t('productionExtraHashtagsLabel')}</Label>
            <Input
              value={values.extra}
              onChange={(e) => set('extra', e.target.value)}
              placeholder={t('productionExtraHashtagsPlaceholder')}
            />
          </div>

          <div className="space-y-1">
            <Label>{t('productionExternalUrlLabel')}</Label>
            <Input
              value={values.externalUrl}
              onChange={(e) => set('externalUrl', e.target.value)}
              placeholder={t('productionExternalUrlPlaceholder')}
            />
          </div>

          {validationError && (
            <p className="text-sm text-destructive" data-testid="post-form-error">
              {validationError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('productionCancelButton')}
            </Button>
            <Button type="submit" disabled={pending || Boolean(validationError)}>
              {pending
                ? t('formSavingButton')
                : isEdit
                  ? t('productionSaveButton')
                  : t('productionScheduleButton')}
            </Button>
          </div>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
