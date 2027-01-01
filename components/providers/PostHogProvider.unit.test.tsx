/**
 * Analytics records a page address up to its `#`. Run against the installed
 * library, because it adds addresses to events, to the visitor and to the browser's
 * storage on its own.
 */
import { render } from '@testing-library/react';
import posthog, { type CaptureResult } from 'posthog-js';

import { PostHogProvider } from './PostHogProvider';
import { dropAddressFragments } from './posthog-address.helpers';

const PAGE = '/dashboard/songs/1';

describe('PostHogProvider: page addresses', () => {
  const previousKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const previousFetch = global.fetch;

  beforeAll(() => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    global.fetch = jest.fn().mockResolvedValue({ status: 200, ok: true, text: async () => '{}' });
    window.history.replaceState(null, '', `${PAGE}#chorus`);
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = previousKey;
    global.fetch = previousFetch;
    posthog.opt_out_capturing();
    window.history.replaceState(null, '', '/');
  });

  it('starts the library with both safeguards and no storage', () => {
    const init = jest.spyOn(posthog, 'init');
    render(<PostHogProvider>page</PostHogProvider>);

    expect(init).toHaveBeenCalledWith(
      'phc_test',
      expect.objectContaining({
        disable_capture_url_hashes: true,
        before_send: dropAddressFragments,
        persistence: 'memory',
      })
    );
    init.mockRestore();
  });

  it('sends and stores no address with the part after #', () => {
    const sent: CaptureResult[] = [];
    posthog.on('eventCaptured', (event: CaptureResult) => sent.push(event));

    posthog.capture('song opened');
    posthog.identify('visitor-1');
    posthog.capture('song played', { from: `https://strummy.example${PAGE}#chorus` });

    expect(sent.map(({ event }) => event)).toEqual(['song opened', '$identify', 'song played']);
    expect(JSON.stringify(sent)).toContain(PAGE);
    expect(JSON.stringify(sent)).not.toContain('chorus');
    expect(JSON.stringify({ ...localStorage })).not.toContain('chorus');
    expect(decodeURIComponent(document.cookie)).not.toContain('chorus');
    // Cookieless: the library leaves nothing of the visitor in the browser.
    const stored = [...Object.keys(localStorage), ...Object.keys(sessionStorage), document.cookie];
    expect(stored.filter((entry) => /ph_|posthog/.test(entry))).toEqual([]);
  });
});

describe('dropAddressFragments', () => {
  it('cuts addresses wherever an event holds one and leaves other text alone', () => {
    const event = {
      event: 'x',
      properties: { $current_url: 'https://a.example/b?c=1#d', title: 'Song #1', count: 2 },
      $set: { last: 'https://a.example/#e' },
      $set_once: { first: 'http://a.example/f#g' },
    } as unknown as CaptureResult;

    expect(dropAddressFragments(event)).toEqual({
      event: 'x',
      properties: { $current_url: 'https://a.example/b?c=1', title: 'Song #1', count: 2 },
      $set: { last: 'https://a.example/' },
      $set_once: { first: 'http://a.example/f' },
    });
    expect(dropAddressFragments(null)).toBeNull();
  });
});
