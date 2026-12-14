'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { HashtagSet } from '@/types/HashtagSet';
import type { CreateHashtagSetInput, UpdateHashtagSetInput } from '@/schemas/HashtagSetSchema';
import { productionErrorKey, throwProductionError } from './production-error.helpers';

const KEY = ['hashtag-sets'] as const;

async function fetchSets(): Promise<HashtagSet[]> {
  const res = await fetch('/api/content/hashtag-sets');
  if (!res.ok) await throwProductionError(res);
  return ((await res.json()).hashtagSets ?? []) as HashtagSet[];
}

export function useHashtagSets() {
  return useQuery({ queryKey: KEY, queryFn: fetchSets });
}

export function useCreateHashtagSet() {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async (input: CreateHashtagSetInput) => {
      const res = await fetch('/api/content/hashtag-sets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) await throwProductionError(res);
      return (await res.json()).hashtagSet as HashtagSet;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success(d('toastHashtagSetCreated'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}

export function useUpdateHashtagSet() {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateHashtagSetInput }) => {
      const res = await fetch(`/api/content/hashtag-sets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) await throwProductionError(res);
      return (await res.json()).hashtagSet as HashtagSet;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success(d('toastHashtagSetUpdated'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}

export function useDeleteHashtagSet() {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/content/hashtag-sets/${id}`, { method: 'DELETE' });
      if (!res.ok) await throwProductionError(res);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success(d('toastHashtagSetDeleted'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}
