import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { LabRowDialog } from './LabRowDialog';

describe('LabRowDialog', () => {
  it('opens with the title and full JSON, copies it and closes', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderWithIntl(<LabRowDialog title="Liked · row 41" value={{ artist: 'Test Artist' }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Liked · row 41' }));
    expect(screen.getByRole('heading', { name: 'Liked · row 41' })).toBeInTheDocument();
    expect(screen.getByText(/"artist": "Test Artist"/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(JSON.stringify({ artist: 'Test Artist' }, null, 2));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(screen.queryByRole('heading', { name: 'Liked · row 41' })).not.toBeInTheDocument();
  });
});
