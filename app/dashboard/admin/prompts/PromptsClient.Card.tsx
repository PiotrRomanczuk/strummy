'use client';

import { useTranslations } from 'next-intl';
import type { PromptTemplateRow } from '@/app/actions/admin/prompts';
import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PromptEditor } from './PromptsClient.Editor';
import { PromptPreview } from './PromptsClient.Preview';
import { PromptTitle } from './PromptsClient.Title';
import { usePromptEdit } from './usePromptEdit';

type Props = {
  prompt: PromptTemplateRow;
  onSaved: (id: string, promptTemplate: string) => void;
};

export const PromptCard = ({ prompt, onSaved }: Props) => {
  const t = useTranslations('AdminPrompts');
  const { isEditing, value, setValue, isSaving, error, isSaved, startEditing, cancel, save } =
    usePromptEdit(prompt, onSaved);

  return (
    <Card className="gap-0 p-4 shadow-none md:p-5" data-testid="prompt-card">
      <div className="flex items-start justify-between gap-3">
        <PromptTitle prompt={prompt} />
        {!isEditing && (
          <Button variant="secondary" size="sm" onClick={startEditing}>
            {t('edit')}
          </Button>
        )}
      </div>

      {isSaved && !isEditing && (
        <div className="mt-3">
          <FormAlert type="success" message={t('saved', { name: prompt.name })} />
        </div>
      )}

      {isEditing ? (
        <PromptEditor
          label={t('editorLabel', { name: prompt.name })}
          value={value}
          error={error}
          isSaving={isSaving}
          onChange={setValue}
          onSave={save}
          onCancel={cancel}
        />
      ) : (
        <PromptPreview text={prompt.prompt_template} />
      )}
    </Card>
  );
};
