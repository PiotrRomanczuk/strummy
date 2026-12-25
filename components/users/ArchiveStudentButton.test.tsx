import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { ArchiveStudentButton } from './ArchiveStudentButton';

const refresh = jest.fn();
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = jest.fn();

describe('ArchiveStudentButton (#1178)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('archives after confirmation and refreshes the card', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    render(<ArchiveStudentButton userId="s1" isArchived={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'archiveStudentButton' }));
    expect(fetchMock).not.toHaveBeenCalled();

    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(
      Array.from(confirm.querySelectorAll('button')).find(
        (b) => b.textContent === 'archiveStudentButton'
      )!
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users/s1',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ studentStatus: 'archived' }),
      })
    );
  });

  it('restores an archived student in one click and shows a failure', async () => {
    fetchMock.mockResolvedValue({ ok: false });
    render(<ArchiveStudentButton userId="s1" isArchived />);
    fireEvent.click(screen.getByRole('button', { name: 'restoreStudentButton' }));
    await waitFor(() => expect(screen.getByText('archiveStudentError')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users/s1',
      expect.objectContaining({
        body: JSON.stringify({ studentStatus: 'active' }),
      })
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  // fetch rejects when the connection is lost; the error screen used to replace the card.
  it.each([
    ['archiving', false],
    ['restoring', true],
  ])(
    'says that %s did not work when the connection drops, and stays usable',
    async (_what, isArchived) => {
      fetchMock
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValue({ ok: true });
      render(<ArchiveStudentButton userId="s1" isArchived={isArchived} />);
      const save = async () => {
        if (isArchived) return screen.getByRole('button', { name: 'restoreStudentButton' });
        const dialog = await screen.findByRole('alertdialog');
        return within(dialog).getByRole('button', { name: 'archiveStudentButton' });
      };
      if (!isArchived)
        fireEvent.click(screen.getByRole('button', { name: 'archiveStudentButton' }));
      fireEvent.click(await save());

      expect(await screen.findByText('archiveStudentError')).toBeInTheDocument();
      expect(refresh).not.toHaveBeenCalled();
      await waitFor(async () => expect(await save()).toBeEnabled());
      fireEvent.click(await save());
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    }
  );
});
