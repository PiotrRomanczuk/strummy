import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { fillAllFromRecording, fillSongFromRecording } from '@/app/actions/song-fill';
import { acceptConfidentSuggestions, decideSuggestion } from '@/app/actions/song-suggestions';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { PendingSuggestion } from '@/lib/song-suggestions/fields';

import { RepertoireStatsAiSuggestion } from './RepertoireStats.AiSuggestion';
import { RepertoireStatsBulkActions } from './RepertoireStats.BulkActions';
import { RepertoireStatsFillButton } from './RepertoireStats.FillButton';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/actions/song-fill', () => ({
  fillSongFromRecording: jest.fn(),
  fillAllFromRecording: jest.fn(),
}));
jest.mock('@/app/actions/song-suggestions', () => ({
  decideSuggestion: jest.fn(),
  acceptConfidentSuggestions: jest.fn(),
}));

const fillOne = jest.mocked(fillSongFromRecording);
const fillAll = jest.mocked(fillAllFromRecording);
const decide = jest.mocked(decideSuggestion);
const acceptAll = jest.mocked(acceptConfidentSuggestions);

const SUGGESTION = {
  id: 's1',
  field: 'level',
  confidence: 0.85,
  source: 'model:x',
  reason: null,
} as unknown as PendingSuggestion;

const FILL_ERRORS: [string, string][] = [
  ['invalid', 'This value cannot be saved.'],
  ['forbidden', 'Only an admin can do this.'],
  ['not-found', 'The song or its analysis is gone.'],
  ['nothing-to-fill', 'The field is no longer empty — reload the page.'],
  ['save-failed', 'Could not save. Try again.'],
];

describe('data quality actions', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each(FILL_ERRORS)('single fill shows the text for "%s"', async (key, text) => {
    fillOne.mockResolvedValue({ ok: false, error: key });
    const user = userEvent.setup();
    renderWithIntl(
      <RepertoireStatsFillButton songId="a" songTitle="Zombie" field="key" value="Am" />
    );
    await user.click(screen.getByRole('button', { name: /Enter/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('single fill confirms in place and reports what was saved', async () => {
    fillOne.mockResolvedValue({ ok: true, value: 'Am' });
    const user = userEvent.setup();
    renderWithIntl(
      <RepertoireStatsFillButton songId="a" songTitle="Zombie" field="key" value="Am" />
    );
    await user.click(screen.getByRole('button', { name: /Enter/ }));
    expect(fillOne).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Saved:/)).toBeInTheDocument();
  });

  it.each([
    ['invalid', 'This proposal cannot be saved.'],
    ['forbidden', 'Only an admin can do this.'],
    ['not-found', 'The proposal is no longer open — reload the page.'],
    ['save-failed', 'Could not save. Try again.'],
  ])('proposal shows the text for "%s"', async (key, text) => {
    decide.mockResolvedValue({ ok: false, error: key });
    const user = userEvent.setup();
    renderWithIntl(<RepertoireStatsAiSuggestion suggestion={SUGGESTION} value="Beginner" />);
    expect(screen.getByText('85% sure')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('proposal shows the stale text when the field was filled meanwhile', async () => {
    decide.mockResolvedValue({ ok: true, decision: 'stale' });
    const user = userEvent.setup();
    renderWithIntl(<RepertoireStatsAiSuggestion suggestion={SUGGESTION} value="Beginner" />);
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('filled meanwhile');
  });

  it('bulk fill does not start without confirmation, then reports the result', async () => {
    fillAll.mockResolvedValue({ ok: true, filled: 4, failed: 0 });
    const user = userEvent.setup();
    renderWithIntl(<RepertoireStatsBulkActions fillValues={4} confidentAi={0} />);
    await user.click(screen.getByRole('button', { name: /Enter everything/ }));
    expect(fillAll).not.toHaveBeenCalled();
    expect(screen.getByText(/Existing values will not be overwritten/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(fillAll).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('status')).toHaveTextContent('Entered 4 values.');
  });

  it('bulk accept needs confirmation and reports skipped fields', async () => {
    acceptAll.mockResolvedValue({ ok: true, accepted: 2, stale: 1, failed: 1 });
    const user = userEvent.setup();
    renderWithIntl(<RepertoireStatsBulkActions fillValues={0} confidentAi={3} />);
    await user.click(screen.getByRole('button', { name: /Accept proposals/ }));
    expect(acceptAll).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Accepted 2; 1 were already filled.'
    );
  });

  it.each([
    ['invalid', 'These values cannot be saved.'],
    ['forbidden', 'Only an admin can do this.'],
    ['save-failed', 'Could not save. Try again.'],
    ['something-new', 'Could not save. Try again.'],
  ])('bulk shows the text for "%s"', async (key, text) => {
    fillAll.mockResolvedValue({ ok: false, error: key });
    const user = userEvent.setup();
    renderWithIntl(<RepertoireStatsBulkActions fillValues={4} confidentAi={0} />);
    await user.click(screen.getByRole('button', { name: /Enter everything/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });
});
