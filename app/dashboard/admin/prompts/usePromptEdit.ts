'use client';

import { useState } from 'react';
import { updatePromptTemplate, type PromptTemplateRow } from '@/app/actions/admin/prompts';
import { classifySaveError, type SaveErrorKind } from './prompts.helpers';

export function usePromptEdit(
  prompt: PromptTemplateRow,
  onSaved: (id: string, promptTemplate: string) => void
) {
  const [isEditing, setIsEditing] = useState(false);
  const [value, setValue] = useState(prompt.prompt_template);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<SaveErrorKind | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const startEditing = () => {
    setValue(prompt.prompt_template);
    setError(null);
    setIsSaved(false);
    setIsEditing(true);
  };

  const cancel = () => {
    setIsEditing(false);
    setError(null);
  };

  const save = async () => {
    setIsSaving(true);
    setError(null);
    const res = await updatePromptTemplate(prompt.id, { prompt_template: value });
    setIsSaving(false);
    if ('error' in res && res.error) {
      setError(classifySaveError(res.error));
      return;
    }
    onSaved(prompt.id, value);
    setIsSaved(true);
    setIsEditing(false);
  };

  return { isEditing, value, setValue, isSaving, error, isSaved, startEditing, cancel, save };
}
