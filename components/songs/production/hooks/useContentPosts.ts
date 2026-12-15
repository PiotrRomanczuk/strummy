'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { ContentPost } from '@/types/ContentPost';
import type {
  CreateContentPostInput,
  UpdateContentPostInput,
  CreateContentPostMetricInput,
} from '@/schemas/ContentPostSchema';
import { productionErrorKey, throwProductionError } from './production-error.helpers';

export const contentPostsKey = (songId?: string) =>
  songId ? (['content-posts', { songId }] as const) : (['content-posts'] as const);

async function fetchPosts(songId?: string): Promise<ContentPost[]> {
  const url = songId ? `/api/content/posts?song_id=${songId}` : '/api/content/posts';
  const res = await fetch(url);
  if (!res.ok) await throwProductionError(res);
  const json = await res.json();
  return json.posts as ContentPost[];
}

export function useContentPosts(songId?: string) {
  return useQuery({
    queryKey: contentPostsKey(songId),
    queryFn: () => fetchPosts(songId),
  });
}

export function useCreateContentPost(songId?: string) {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async (input: CreateContentPostInput) => {
      const res = await fetch('/api/content/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) await throwProductionError(res);
      return (await res.json()).post as ContentPost;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['content-posts'] });
      qc.invalidateQueries({ queryKey: ['content-calendar'] });
      if (songId) qc.invalidateQueries({ queryKey: contentPostsKey(songId) });
      toast.success(d('toastPostScheduled'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}

export function useUpdateContentPost(songId?: string) {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateContentPostInput }) => {
      const res = await fetch(`/api/content/posts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) await throwProductionError(res);
      return (await res.json()).post as ContentPost;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['content-posts'] });
      qc.invalidateQueries({ queryKey: ['content-calendar'] });
      if (songId) qc.invalidateQueries({ queryKey: contentPostsKey(songId) });
      toast.success(d('toastPostUpdated'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}

export function useDeleteContentPost(songId?: string) {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/content/posts/${id}`, { method: 'DELETE' });
      if (!res.ok) await throwProductionError(res);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['content-posts'] });
      qc.invalidateQueries({ queryKey: ['content-calendar'] });
      if (songId) qc.invalidateQueries({ queryKey: contentPostsKey(songId) });
      toast.success(d('toastPostDeleted'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}

export function useUpdatePostMetrics(songId?: string) {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: CreateContentPostMetricInput }) => {
      const res = await fetch(`/api/content/posts/${id}/metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) await throwProductionError(res);
      return (await res.json()).post as ContentPost;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['content-posts'] });
      qc.invalidateQueries({ queryKey: ['content-calendar'] });
      if (songId) qc.invalidateQueries({ queryKey: contentPostsKey(songId) });
      toast.success(d('toastMetricsSaved'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}
