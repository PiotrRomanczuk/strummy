'use client';

import { type FormEvent, useState } from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'next/navigation';

import { submitTeacherLead } from '@/app/actions/teacher-leads';
import { isActionError } from '@/lib/api/action-result';
import {
  FIELD_IDS,
  VALIDATED_FIELDS,
  type LeadFieldErrors,
  type ValidatedField,
} from './teacher-lead-form.constants';
import { EMPTY_LEAD, toSubmission, validateLead } from './teacher-lead-form.helpers';
import type { LeadFieldValues, SetLeadField } from './teacher-lead-form.types';

/** The server action, with a lost connection turned into the same refusal. */
async function send(values: LeadFieldValues, source: string): Promise<string | null> {
  try {
    const result = await submitTeacherLead(toSubmission(values, source));
    return isActionError(result) ? result.error : null;
  } catch {
    return 'errors.generic';
  }
}

export function useTeacherLeadForm() {
  const searchParams = useSearchParams();
  const [values, setValues] = useState<LeadFieldValues>(EMPTY_LEAD);
  const [errors, setErrors] = useState<LeadFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const setField: SetLeadField = (key, value) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    // An error the visitor is already fixing has stopped being information.
    setErrors((previous) => ({ ...previous, [key]: undefined }));
    setServerError(null);
  };

  const validateField = (field: ValidatedField) => {
    // Leaving a field the visitor has not filled in yet is not a mistake.
    if (!values[field]) return;
    setErrors((previous) => ({ ...previous, [field]: validateLead(values)[field] }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const found = validateLead(values);
    // Rendered at once: a field in the closed section must be open before it can take focus.
    // Cleared first, so a message still standing appears again and reopens its section.
    flushSync(() => setErrors({}));
    flushSync(() => setErrors(found));
    setServerError(null);
    const first = VALIDATED_FIELDS.find((field) => found[field]);
    if (first) {
      form.querySelector<HTMLElement>(`#${FIELD_IDS[first]}`)?.focus();
      return;
    }
    setSubmitting(true);
    // Campaign attribution comes from the URL the link carried, never a field.
    const source = searchParams.get('source') ?? searchParams.get('utm_source') ?? '';
    const refusal = await send(values, source);
    setSubmitting(false);
    // A schema key the client did not catch is still shown above the button.
    if (refusal) setServerError(refusal);
    else setDone(true);
  };

  return { values, errors, serverError, submitting, done, setField, validateField, handleSubmit };
}
