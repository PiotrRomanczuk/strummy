import { format } from 'date-fns';
import type { CreateContentPostInput, UpdateContentPostInput } from '@/schemas/ContentPostSchema';
import type { ContentPlatform, ContentPost, ContentPostStatus } from '@/types/ContentPost';

export interface PostFormValues {
  platform: ContentPlatform;
  status: ContentPostStatus;
  /** `datetime-local` value: the viewer's wall-clock time. */
  scheduledAt: string;
  hook: string;
  caption: string;
  extra: string;
  setIds: string[];
  externalUrl: string;
}

/** A stored instant (UTC) as the local time a `datetime-local` input expects. */
export function toLocalInputValue(iso: string | null | undefined): string {
  return iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : '';
}

export function initialPostValues(post?: ContentPost | null): PostFormValues {
  return {
    platform: post?.platform ?? 'tiktok',
    status: post?.status ?? 'planned',
    scheduledAt: toLocalInputValue(post?.scheduled_at),
    hook: post?.hook ?? '',
    caption: post?.caption ?? '',
    extra: (post?.extra_hashtags ?? []).join(' '),
    setIds: post?.hashtag_set_ids ?? [],
    externalUrl: post?.external_url ?? '',
  };
}

/** The columns the form edits; an emptied text field is `null`. */
function toPostFields(values: PostFormValues) {
  return {
    platform: values.platform,
    status: values.status,
    scheduled_at: values.scheduledAt ? new Date(values.scheduledAt).toISOString() : null,
    hook: values.hook || null,
    caption: values.caption || null,
    hashtag_set_ids: values.setIds,
    extra_hashtags: values.extra.split(/\s+/).filter(Boolean),
    external_url: values.externalUrl || null,
  };
}

/** Only what differs from the values the form opened with. */
export function changedPostFields(
  before: PostFormValues,
  after: PostFormValues
): UpdateContentPostInput {
  const old: Record<string, unknown> = toPostFields(before);
  const changed = Object.entries(toPostFields(after)).filter(
    ([key, value]) => JSON.stringify(value) !== JSON.stringify(old[key])
  );
  return Object.fromEntries(changed) as UpdateContentPostInput;
}

export function newPostInput(songId: string, values: PostFormValues): CreateContentPostInput {
  const fields = toPostFields(values);
  return {
    ...fields,
    song_id: songId,
    scheduled_at: fields.scheduled_at ?? undefined,
    hook: fields.hook ?? undefined,
    caption: fields.caption ?? undefined,
    external_url: fields.external_url ?? undefined,
  };
}
