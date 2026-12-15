'use client';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PromptTemplateRow } from '@/app/actions/admin/prompts';
import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { PromptAddFields } from './PromptsClient.AddFields';
import type { AddFieldErrors } from './prompts-add.helpers';
import { usePromptCreate } from './usePromptCreate';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (prompt: PromptTemplateRow) => void;
};

const ERROR_KEYS = {
  testAccount: 'testAccount',
  forbidden: 'forbidden',
  failed: 'createError',
} as const;

type Translate = ReturnType<typeof useTranslations>;

function fieldMessages(errors: AddFieldErrors, t: Translate) {
  return Object.fromEntries(
    Object.entries(errors).map(([name, kind]) => [
      name,
      t(kind === 'tooLong' ? 'add.tooLong' : 'add.required'),
    ])
  );
}

export const PromptAddDialog = ({ open, onOpenChange, onCreated }: Props) => {
  const t = useTranslations('AdminPrompts');
  const form = usePromptCreate(onCreated, () => onOpenChange(false));

  const handleOpenChange = (next: boolean) => {
    if (form.isSaving) return;
    if (!next) form.reset();
    onOpenChange(next);
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={handleOpenChange}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{t('add.title')}</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <form onSubmit={form.submit} noValidate className="space-y-4 p-4 md:p-0">
          <PromptAddFields
            values={form.values}
            errors={fieldMessages(form.fieldErrors, t)}
            isDisabled={form.isSaving}
            onChange={form.change}
          />
          {form.error && (
            <FormAlert
              type={form.error === 'testAccount' ? 'info' : 'error'}
              message={t(ERROR_KEYS[form.error])}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={form.isSaving}
              onClick={() => handleOpenChange(false)}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={form.isSaving}>
              {form.isSaving && <Loader2 className="animate-spin" aria-hidden="true" />}
              {form.isSaving ? t('add.submitting') : t('add.submit')}
            </Button>
          </div>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
