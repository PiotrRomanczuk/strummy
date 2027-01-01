'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { assignStudentToTeacher, endCollaboration } from '@/app/actions/teacher-student-links';

export type CollaborationFeedback = { kind: 'ok' | 'error'; key: string };

/** The action's fixed refusal texts → message keys; anything else is the fallback. */
const ERROR_KEYS: Record<string, string> = {
  'The chosen person is not an active teacher': 'collaborationAdminErrorTeacher',
  'This profile is not an active student': 'collaborationAdminErrorStudent',
};
const FALLBACK = 'collaborationAdminErrorFallback';
/** Someone ended it a moment earlier: the goal is reached, only the list is stale. */
const ALREADY_ENDED = 'No active collaboration with this student';

/** Admin: assign the student to a teacher, end a teacher's collaboration, then refresh the card. */
export function useCollaborationAdmin(studentId: string) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<CollaborationFeedback | null>(null);

  const assign = (teacherId: string, onDone: () => void) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await assignStudentToTeacher({ studentId, teacherId });
      if ('error' in result) {
        setFeedback({ kind: 'error', key: ERROR_KEYS[result.error] ?? FALLBACK });
        return;
      }
      onDone();
      const key =
        result.status === 'already_active'
          ? 'collaborationAdminAlready'
          : 'collaborationAdminAssigned';
      setFeedback({ kind: 'ok', key });
      router.refresh();
    });
  };

  const end = (teacherId: string, onDone: () => void) => {
    setFeedback(null);
    startTransition(async () => {
      const result = await endCollaboration({ studentId, teacherId });
      onDone();
      if (result.error && result.error !== ALREADY_ENDED) {
        setFeedback({ kind: 'error', key: FALLBACK });
        return;
      }
      setFeedback({ kind: 'ok', key: 'collaborationAdminEndedOk' });
      router.refresh();
    });
  };

  return { isPending, feedback, assign, end };
}
