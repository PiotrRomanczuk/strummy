import { z } from 'zod';

export const PROMPT_CATEGORIES = [
  'email',
  'lesson_notes',
  'practice_plan',
  'progress_report',
  'feedback',
  'reminder',
  'custom',
] as const;

/** The add-template form and `createPromptTemplate` share this schema. */
export const createPromptTemplateSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name too long'),
  category: z.enum(PROMPT_CATEGORIES, { message: 'Category is required' }),
  description: z
    .string()
    .trim()
    .max(500, 'Description too long')
    .transform((v) => (v === '' ? null : v))
    .nullish(),
  prompt_template: z
    .string()
    .trim()
    .min(1, 'Template text is required')
    .max(20000, 'Template too long'),
});

export type CreatePromptTemplateInput = z.input<typeof createPromptTemplateSchema>;

export type PromptCategory = (typeof PROMPT_CATEGORIES)[number];
