'use client';

import { useState, useTransition } from 'react';

import { saveAssignmentAsTemplate } from '@/app/actions/assignment-templates';

export type SaveAsTemplateState =
  { kind: 'idle' } | { kind: 'saved'; templateId: string } | { kind: 'error' };

/** Copies an assignment into a reusable template; exposes the outcome for a notice. */
export const useSaveAsTemplate = (assignmentId: string) => {
  const [isPending, startTransition] = useTransition();
  const [state, setState] = useState<SaveAsTemplateState>({ kind: 'idle' });

  const save = () => {
    if (isPending) return;
    setState({ kind: 'idle' });
    startTransition(async () => {
      const result = await saveAssignmentAsTemplate(assignmentId).catch(() => null);
      if (!result || 'error' in result) setState({ kind: 'error' });
      else setState({ kind: 'saved', templateId: result.templateId });
    });
  };

  return { state, isPending, save };
};
