'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { carryOutDeletionRequest } from '@/app/actions/account-deletion-requests';
import type {
  CarryOutError,
  DeletionOutcome,
  DeletionRequest,
} from '@/lib/services/account-deletion.types';

/** What the panel above the list shows: a fresh result, a repeat, or a reopened record. */
export type OutcomePanel = {
  status: 'anonymized' | 'already_anonymized' | 'reopened';
  outcome: DeletionOutcome | null;
};

/** The confirmation target, the call, and what the admin sees afterwards. */
export function useCarryOutDeletion() {
  const router = useRouter();
  const inFlight = useRef(false);
  const [target, setTarget] = useState<DeletionRequest | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<CarryOutError | null>(null);
  const [panel, setPanel] = useState<OutcomePanel | null>(null);

  const open = (request: DeletionRequest) => {
    setError(null);
    setTarget(request);
  };
  const close = () => {
    if (!inFlight.current) setTarget(null);
  };
  const reopen = (outcome: DeletionOutcome) => setPanel({ status: 'reopened', outcome });
  const confirm = async () => {
    if (!target || inFlight.current) return;
    inFlight.current = true;
    setIsPending(true);
    setError(null);
    try {
      const response = await carryOutDeletionRequest({ profileId: target.profileId });
      if ('error' in response) {
        setError(response.error);
        // Not a proven rollback: the row may have changed, so reload the list.
        if (response.error === 'failed') router.refresh();
        return;
      }
      setPanel(response.result);
      setTarget(null);
      router.refresh();
    } catch {
      // No answer at all: it may have been carried out. The list tells.
      setError('lost');
      router.refresh();
    } finally {
      inFlight.current = false;
      setIsPending(false);
    }
  };

  const dismiss = () => setPanel(null);
  return { target, isPending, error, panel, open, close, confirm, reopen, dismiss };
}
