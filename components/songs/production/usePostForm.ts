'use client';

import { useState } from 'react';
import type { ContentPost } from '@/types/ContentPost';
import { useCreateContentPost, useUpdateContentPost } from './hooks/useContentPosts';
import {
  changedPostFields,
  initialPostValues,
  newPostInput,
  type PostFormValues,
} from './post-form.helpers';

/**
 * State of one opening of the post form. The values are read from `post` on
 * mount, so the caller mounts the form anew (by `key`) for each post.
 */
export function usePostForm(songId: string, post: ContentPost | null, close: () => void) {
  const [initial] = useState(() => initialPostValues(post));
  const [values, setValues] = useState(initial);
  const create = useCreateContentPost(songId);
  const update = useUpdateContentPost(songId);

  const set = <K extends keyof PostFormValues>(key: K, value: PostFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const save = () => {
    if (!post) {
      create.mutate(newPostInput(songId, values), { onSuccess: close });
      return;
    }
    const input = changedPostFields(initial, values);
    if (Object.keys(input).length === 0) close();
    else update.mutate({ id: post.id, input }, { onSuccess: close });
  };

  return { values, set, save, pending: create.isPending || update.isPending };
}
