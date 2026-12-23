'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { carryOutDeletionRequest } from '@/app/actions/account-deletion-requests';
import type {
  CarryOutError,
  CarryOutResult,
  DeletionRequest,
} from '@/lib/services/account-deletion.types';

/** The confirmation target, the call, and what the admin sees afterwards. */
export function useCarryOutDeletion() {
  const router = useRouter();
  const [target, setTarget] = useState<DeletionRequest | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<CarryOutError | null>(null);
  const [outcome, setOutcome] = useState<CarryOutResult | null>(null);

  const open = (request: DeletionRequest) => {
    setError(null);
    setTarget(request);
  };
  const close = () => {
    if (!isPending) setTarget(null);
  };
  const confirm = async () => {
    if (!target) return;
    setIsPending(true);
    setError(null);
    const response = await carryOutDeletionRequest({ profileId: target.profileId });
    setIsPending(false);
    if ('error' in response) {
      setError(response.error);
      return;
    }
    setOutcome(response.result);
    setTarget(null);
    router.refresh();
  };

  return {
    target,
    isPending,
    error,
    outcome,
    open,
    close,
    confirm,
    dismiss: () => setOutcome(null),
  };
}
