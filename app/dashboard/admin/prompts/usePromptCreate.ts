'use client';

import { useState, type FormEvent } from 'react';
import { createPromptTemplate, type PromptTemplateRow } from '@/app/actions/admin/prompts';
import type { PromptCategory } from '@/schemas/PromptTemplateSchema';
import { classifySaveError, type SaveErrorKind } from './prompts.helpers';
import {
  EMPTY_ADD_FORM,
  validateAddForm,
  type AddFieldErrors,
  type AddFieldName,
  type AddFormValues,
} from './prompts-add.helpers';

export function usePromptCreate(
  onCreated: (prompt: PromptTemplateRow) => void,
  onClose: () => void
) {
  const [values, setValues] = useState<AddFormValues>(EMPTY_ADD_FORM);
  const [fieldErrors, setFieldErrors] = useState<AddFieldErrors>({});
  const [error, setError] = useState<SaveErrorKind | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const reset = () => {
    setValues(EMPTY_ADD_FORM);
    setFieldErrors({});
    setError(null);
  };

  const change = (name: AddFieldName, value: string) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const invalid = validateAddForm(values);
    setFieldErrors(invalid);
    if (Object.keys(invalid).length > 0) return;

    setIsSaving(true);
    setError(null);
    const res = await createPromptTemplate({
      ...values,
      category: values.category as PromptCategory,
    });
    setIsSaving(false);
    if ('error' in res) {
      setError(classifySaveError(res.error));
      return;
    }
    onCreated(res.prompt);
    reset();
    onClose();
  };

  return { values, fieldErrors, error, isSaving, reset, change, submit };
}
