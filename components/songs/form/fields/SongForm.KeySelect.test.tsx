import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { Constants } from '@/types/database.types';

import { SongFormKeySelect } from './SongForm.KeySelect';

describe('SongFormKeySelect', () => {
  it('offers "don\'t know" first and is not required, so no key is ever guessed', () => {
    renderWithIntl(<SongFormKeySelect value="" onChange={jest.fn()} />);
    const select = screen.getByRole('combobox');

    expect(select).not.toBeRequired();
    expect(select).toHaveValue('');
    expect(screen.getAllByRole('option')[0]).toHaveTextContent("Don't know yet");
  });

  it('offers every key a song can have, once, majors apart from minors', () => {
    renderWithIntl(<SongFormKeySelect value="" onChange={jest.fn()} />);
    const keysIn = (group: string) =>
      within(screen.getByRole('group', { name: group }))
        .getAllByRole('option')
        .map((option) => option.textContent);

    expect([...keysIn('Major'), ...keysIn('Minor')].sort()).toEqual(
      [...Constants.public.Enums.music_key].sort()
    );
    expect(keysIn('Major')).toContain('Bb');
    expect(keysIn('Minor')).toContain('Ebm');
  });
});
