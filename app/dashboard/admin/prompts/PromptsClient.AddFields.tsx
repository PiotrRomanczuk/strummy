'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { PROMPT_CATEGORIES } from '@/schemas/PromptTemplateSchema';
import type { AddFieldName, AddFormValues } from './prompts-add.helpers';

type Props = {
  values: AddFormValues;
  errors: Partial<Record<AddFieldName, string>>;
  isDisabled: boolean;
  onChange: (name: AddFieldName, value: string) => void;
};

function Field(props: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.id}>{props.label}</Label>
      {props.children}
      {props.error && (
        <p id={`${props.id}-error`} className="text-xs text-destructive">
          {props.error}
        </p>
      )}
    </div>
  );
}

function CategorySelect({ values, errors, isDisabled, onChange }: Props) {
  const t = useTranslations('AdminPrompts.add');
  const tc = useTranslations('AdminPrompts.categories');
  return (
    <Select
      value={values.category || undefined}
      disabled={isDisabled}
      onValueChange={(value) => onChange('category', value)}
    >
      <SelectTrigger
        id="prompt-category"
        className="w-full"
        aria-invalid={!!errors.category}
        aria-describedby={errors.category ? 'prompt-category-error' : undefined}
      >
        <SelectValue placeholder={t('categoryPlaceholder')} />
      </SelectTrigger>
      <SelectContent>
        {PROMPT_CATEGORIES.map((c) => (
          <SelectItem key={c} value={c}>
            {tc(c)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export const PromptAddFields = (props: Props) => {
  const { values, errors, isDisabled, onChange } = props;
  const t = useTranslations('AdminPrompts.add');

  return (
    <>
      <Field id="prompt-name" label={`${t('name')} *`} error={errors.name}>
        <Input
          id="prompt-name"
          value={values.name}
          placeholder={t('namePlaceholder')}
          disabled={isDisabled}
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? 'prompt-name-error' : undefined}
          onChange={(e) => onChange('name', e.target.value)}
        />
      </Field>
      <Field id="prompt-category" label={`${t('category')} *`} error={errors.category}>
        <CategorySelect {...props} />
      </Field>
      <Field id="prompt-description" label={t('description')} error={errors.description}>
        <Input
          id="prompt-description"
          value={values.description}
          placeholder={t('descriptionPlaceholder')}
          disabled={isDisabled}
          onChange={(e) => onChange('description', e.target.value)}
        />
      </Field>
      <Field id="prompt-text" label={`${t('text')} *`} error={errors.prompt_template}>
        <Textarea
          id="prompt-text"
          value={values.prompt_template}
          placeholder={t('textPlaceholder')}
          disabled={isDisabled}
          aria-invalid={!!errors.prompt_template}
          aria-describedby={errors.prompt_template ? 'prompt-text-error' : undefined}
          className="h-32 font-mono text-[12.5px] md:text-[12.5px]"
          onChange={(e) => onChange('prompt_template', e.target.value)}
        />
      </Field>
    </>
  );
};
