import { AddSongRecordingSchema, recordingAddress, recordingEmbed } from './SongRecordingSchema';

const ID = 'dQw4w9WgXcQ';
const WATCH = `https://www.youtube.com/watch?v=${ID}`;

describe('recordingAddress', () => {
  it.each([
    [`https://youtu.be/${ID}?si=abc`, WATCH],
    [`  https://www.youtube.com/watch?v=${ID}&list=PL1&t=30s `, WATCH],
    [`https://m.youtube.com/watch?v=${ID}`, WATCH],
    [`https://www.youtube.com/live/${ID}`, WATCH],
    [`https://youtube.com/shorts/${ID}?feature=share`, `https://www.youtube.com/shorts/${ID}`],
    [
      'https://www.tiktok.com/@piotr.gra/video/7301234567890123456?is_from_webapp=1',
      'https://www.tiktok.com/@piotr.gra/video/7301234567890123456',
    ],
    ['https://vm.tiktok.com/ZMabc123/', 'https://vm.tiktok.com/ZMabc123'],
    [
      'https://m.tiktok.com/@piotr.gra/video/7301234567890123456',
      'https://www.tiktok.com/@piotr.gra/video/7301234567890123456',
    ],
    ['https://www.tiktok.com/t/ZTabc123/', 'https://www.tiktok.com/t/ZTabc123'],
  ])('stores %s in one form', (link, address) => {
    expect(recordingAddress(link)).toBe(address);
    // The stored form is stable, so the same video is recognised as already added.
    expect(recordingAddress(address)).toBe(address);
  });

  it.each([
    '',
    'hurt',
    'https://www.youtube.com/@strummy',
    'https://www.youtube.com/results?search_query=hurt',
    'https://www.youtube.com/watch?v=short',
    'https://studio.youtube.com/video/dQw4w9WgXcQ/edit',
    'https://www.tiktok.com/@piotr.gra',
    'https://www.tiktok.com/foryou',
    'https://www.tiktok.com/t/',
    'https://vm.tiktok.com/t/',
    'https://vm.tiktok.com/',
    'https://ads.tiktok.com/@a/video/1',
    'https://eviltiktok.com/@a/video/1',
    `http://www.youtube.com/watch?v=${ID}`,
    'javascript:alert(1)',
    `https://youtube.com.example.org/watch?v=${ID}`,
  ])('refuses %s', (link) => {
    expect(recordingAddress(link)).toBeNull();
  });
});

describe('AddSongRecordingSchema', () => {
  const songId = '62a9c235-aed2-4912-a78b-0f079079ac92';

  it('gives the stored form of the link', () => {
    const parsed = AddSongRecordingSchema.parse({
      songId,
      kind: 'slow',
      url: `https://youtu.be/${ID}`,
    });
    expect(parsed).toEqual({ songId, kind: 'slow', url: WATCH });
  });

  it('refuses an unknown kind and a link that is not a video', () => {
    expect(AddSongRecordingSchema.safeParse({ songId, kind: 'live', url: WATCH }).success).toBe(
      false
    );
    expect(AddSongRecordingSchema.safeParse({ songId, kind: 'full', url: 'x' }).success).toBe(
      false
    );
  });
});

describe('recordingEmbed', () => {
  it('plays YouTube from the cookie-less domain, a short upright, and leaves TikTok to its site', () => {
    const src = `https://www.youtube-nocookie.com/embed/${ID}`;
    expect(recordingEmbed(WATCH)).toEqual({ src, isUpright: false });
    expect(recordingEmbed(`https://www.youtube.com/shorts/${ID}`)).toEqual({
      src,
      isUpright: true,
    });
    expect(recordingEmbed('https://vm.tiktok.com/ZMabc123')).toBeNull();
  });
});
