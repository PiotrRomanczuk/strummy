import { createPromptTemplateSchema } from '@/schemas/PromptTemplateSchema';

export type AddFieldName = 'name' | 'category' | 'description' | 'prompt_template';
export type AddFormValues = Record<AddFieldName, string>;
export type AddFieldErrors = Partial<Record<AddFieldName, 'required' | 'tooLong'>>;

export const EMPTY_ADD_FORM: AddFormValues = {
  name: '',
  category: '',
  description: '',
  prompt_template: '',
};

const FIELDS: readonly AddFieldName[] = ['name', 'category', 'description', 'prompt_template'];

/** Validates with the schema `createPromptTemplate` uses; returns the kind of error per field. */
export function validateAddForm(values: AddFormValues): AddFieldErrors {
  const result = createPromptTemplateSchema.safeParse(values);
  if (result.success) return {};
  const errors: AddFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as AddFieldName;
    if (!FIELDS.includes(field) || errors[field]) continue;
    errors[field] = issue.code === 'too_big' ? 'tooLong' : 'required';
  }
  return errors;
}
