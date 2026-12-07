import { TeacherLeadFormSchema, type TeacherLeadFormData } from '@/schemas/TeacherLeadSchema';
import { VALIDATED_FIELDS, type LeadFieldErrors } from './teacher-lead-form.constants';
import type { LeadFieldValues } from './teacher-lead-form.types';

export const EMPTY_LEAD: LeadFieldValues = {
  fullName: '',
  email: '',
  phone: '',
  teachingContext: undefined,
  studentCount: undefined,
  biggestPain: '',
  wantsContact: true,
  website: '',
};

export function toSubmission(values: LeadFieldValues, source: string): TeacherLeadFormData {
  return { ...values, source, website: values.website === '' ? '' : undefined };
}

export function validateLead(values: LeadFieldValues): LeadFieldErrors {
  const parsed = TeacherLeadFormSchema.safeParse(toSubmission(values, ''));
  if (parsed.success) return {};
  const errors: LeadFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = VALIDATED_FIELDS.find((name) => name === issue.path[0]);
    if (field) errors[field] ??= issue.message;
  }
  return errors;
}
