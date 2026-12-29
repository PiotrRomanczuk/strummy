import * as z from 'zod';

import { isYoutubeVideoUrl } from './SongLinkSchema';

/** A teacher's own recording of a song (`song_recordings`): a link to one video on YouTube or TikTok, with its kind. */

/** In the order the page lists them. */
export const RECORDING_KINDS = ['full', 'slow', 'fragment', 'short'] as const;
export type RecordingKind = (typeof RECORDING_KINDS)[number];

const VIDEO_ID = /^[\w-]{11}$/;
/** `/@name/video/123…` on the site itself, and the two forms the app's Share button gives. */
const TIKTOK_VIDEO = /^\/@[\w.-]+\/video\/\d+$/;
const TIKTOK_SITE_SHARE = /^\/t\/\w{6,}$/;
const TIKTOK_SHORT_HOST_SHARE = /^\/\w{6,}$/;

const youtubeAddress = (url: URL): string | null => {
  const [first, second] = url.pathname.split('/').filter(Boolean);
  const isShort = first === 'shorts';
  const id =
    url.hostname === 'youtu.be'
      ? first
      : isShort || first === 'live'
        ? second
        : url.searchParams.get('v');
  if (!id || !VIDEO_ID.test(id)) return null;
  return isShort ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
};

const tiktokAddress = ({ hostname, pathname }: URL): string | null => {
  const path = pathname.replace(/\/$/, '');
  if (hostname === 'vm.tiktok.com' || hostname === 'vt.tiktok.com') {
    return TIKTOK_SHORT_HOST_SHARE.test(path) ? `https://${hostname}${path}` : null;
  }
  const isSite = ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com'].includes(hostname);
  const isVideo = TIKTOK_VIDEO.test(path) || TIKTOK_SITE_SHARE.test(path);
  return isSite && isVideo ? `https://www.tiktok.com${path}` : null;
};

/**
 * The one form a link is stored in: tracking and playlist parameters gone, every YouTube form as `watch?v=` (or
 * `/shorts/`, which tells the page the video is upright). Null for anything that is not one video on the two sites.
 */
export const recordingAddress = (value: string): string | null => {
  const link = value.trim();
  if (isYoutubeVideoUrl(link)) return youtubeAddress(new URL(link));
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  return url.protocol === 'https:' ? tiktokAddress(url) : null;
};

export const AddSongRecordingSchema = z.object({
  songId: z.string().uuid(),
  kind: z.enum(RECORDING_KINDS),
  url: z
    .string()
    .max(500)
    .transform((value, ctx) => {
      const address = recordingAddress(value);
      if (address) return address;
      ctx.addIssue({ code: 'custom', message: 'invalid_link' });
      return z.NEVER;
    }),
});
export type AddSongRecordingInput = z.input<typeof AddSongRecordingSchema>;

export const SongRecordingRowSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(RECORDING_KINDS),
  url: z.string(),
  created_by: z.string().uuid().nullable(),
});

export interface SongRecording {
  id: string;
  kind: RecordingKind;
  url: string;
  createdBy: string | null;
}

/** What the page puts in the frame for a stored YouTube address; null for TikTok, which opens on its own site. */
export const recordingEmbed = (address: string): { src: string; isUpright: boolean } | null => {
  const url = new URL(address);
  if (url.hostname !== 'www.youtube.com') return null;
  const isUpright = url.pathname.startsWith('/shorts/');
  const id = isUpright ? url.pathname.slice('/shorts/'.length) : url.searchParams.get('v');
  return { src: `https://www.youtube-nocookie.com/embed/${id}`, isUpright };
};
