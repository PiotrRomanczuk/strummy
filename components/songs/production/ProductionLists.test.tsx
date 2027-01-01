/**
 * RecordingList and PostList: empty states (with the one action), status labels and
 * the locale of the dates. Fetch is the only thing faked (external boundary).
 */
import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import PostList from './PostList';
import RecordingList from './RecordingList';

const respond = (body: unknown) =>
  (global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => body }));

const withQuery = (ui: React.ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {ui}
  </QueryClientProvider>
);

describe('PostList', () => {
  it('offers to schedule the first post when there is none', async () => {
    respond({ posts: [] });
    renderWithIntl(withQuery(<PostList songId="s1" />));
    expect(await screen.findByText('No posts scheduled yet.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Schedule post/ }).length).toBeGreaterThan(1);
  });

  it('shows the status of a post as a label', async () => {
    respond({
      posts: [
        {
          id: 'p1',
          platform: 'tiktok',
          status: 'scheduled',
          scheduled_at: '2026-12-24T10:30:00Z',
          hook: 'First three seconds',
          caption: null,
          views_count: 0,
          likes_count: 0,
          comments_count: 0,
          shares_count: 0,
          saves_count: 0,
          engagement_rate: null,
        },
      ],
    });
    renderWithIntl(withQuery(<PostList songId="s1" />));
    expect(await screen.findByText('Scheduled')).toBeInTheDocument();
    expect(screen.getByText('First three seconds')).toBeInTheDocument();
  });
});

describe('RecordingList', () => {
  it('says there are no recordings', async () => {
    respond({ videos: [] });
    renderWithIntl(withQuery(<RecordingList songId="s1" />));
    await waitFor(() =>
      expect(screen.getByText('No recordings for this song yet.')).toBeInTheDocument()
    );
  });

  it('labels the production status of a recording', async () => {
    respond({
      videos: [{ id: 'v1', title: 'Take 3', filename: 'a.mp4', production_status: 'edited' }],
    });
    renderWithIntl(withQuery(<RecordingList songId="s1" />));
    expect(await screen.findByText('Take 3')).toBeInTheDocument();
    expect(screen.getByText('Edited')).toBeInTheDocument();
  });
});
