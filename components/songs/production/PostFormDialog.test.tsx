/**
 * The post form opened from the list: it holds the post being edited, starts
 * empty for a new one and sends only what was changed. Fetch is the only fake.
 *
 * @jest-environment ./lib/testing/jest.warsaw-environment.ts
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import PostList from './PostList';

const SCHEDULED_AT = '2031-06-06T18:00:00.000Z';

const post = (id: string, hook: string, over: Record<string, unknown> = {}) => ({
  id,
  platform: 'instagram',
  status: 'failed',
  scheduled_at: SCHEDULED_AT,
  hook,
  caption: 'Caption',
  hashtag_set_ids: [],
  extra_hashtags: ['#riff'],
  external_url: null,
  views_count: 0,
  likes_count: 0,
  ...over,
});

const fetchMock = jest.fn();

function open() {
  const posts = [post('p1', 'First hook'), post('p2', 'Second hook', { platform: 'tiktok' })];
  fetchMock.mockImplementation(async (url: string) => ({
    ok: true,
    json: async () => (url.includes('hashtag') ? { sets: [] } : { posts, post: posts[0] }),
  }));
  global.fetch = fetchMock;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderWithIntl(
    <QueryClientProvider client={client}>
      <PostList songId="s1" />
    </QueryClientProvider>
  );
  return userEvent.setup();
}

const patches = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');

async function edit(user: ReturnType<typeof userEvent.setup>, hook: string) {
  const row = (await screen.findByText(hook)).closest('li') as HTMLElement;
  await user.click(within(row).getByRole('button', { name: 'Edit' }));
  return screen.getByRole('dialog');
}

const field = (dialog: HTMLElement, selector: string) =>
  dialog.querySelector(selector) as HTMLInputElement;

beforeEach(() => {
  fetchMock.mockReset();
  // Desktop: the responsive dialog is a Dialog, which jsdom can drive.
  jest.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: true,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      }) as unknown as MediaQueryList
  );
});

describe('PostFormDialog', () => {
  it('holds the post being edited, with the time in the local zone', async () => {
    const user = open();
    const dialog = await edit(user, 'First hook');

    expect(field(dialog, 'input[maxlength="280"]')).toHaveValue('First hook');
    // 18:00 UTC in Warsaw, the zone of this file (see the top).
    expect(field(dialog, 'input[type="datetime-local"]')).toHaveValue('2031-06-06T20:00');
    const [platform, status] = within(dialog).getAllByRole('combobox');
    expect(platform).toHaveTextContent('Instagram');
    expect(status).toHaveTextContent('Failed');
  });

  it('follows the post: another one, then an empty form for a new one', async () => {
    const user = open();
    await edit(user, 'First hook');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    const second = await edit(user, 'Second hook');
    expect(field(second, 'input[maxlength="280"]')).toHaveValue('Second hook');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: /Schedule post/ }));
    const fresh = screen.getByRole('dialog');
    expect(field(fresh, 'input[maxlength="280"]')).toHaveValue('');
    expect(field(fresh, 'input[type="datetime-local"]')).toHaveValue('');
  });

  it('changes nothing when saved as opened', async () => {
    const user = open();
    await edit(user, 'First hook');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(patches()).toHaveLength(0);
  });

  it('sends only the changed fields, an emptied one as null', async () => {
    const user = open();
    const dialog = await edit(user, 'First hook');
    await user.clear(field(dialog, 'input[maxlength="280"]'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(patches()).toHaveLength(1));
    expect(JSON.parse(patches()[0][1].body)).toEqual({ hook: null });
  });
});
