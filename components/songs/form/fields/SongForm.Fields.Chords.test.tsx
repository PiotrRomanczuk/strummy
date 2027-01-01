/** The chord strip of the song form: a chip per chord, a box to add one, a click to remove one. */

import { useState } from 'react';
import { fireEvent, screen } from '@testing-library/react';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { parseChordsString, SongFormFieldsChords } from './SongForm.Fields.Chords';

const onChange = jest.fn();
const Strip = ({ initial }: { initial: string[] }) => {
  const [chords, setChords] = useState(initial);
  onChange.mockImplementation(setChords);
  return <SongFormFieldsChords chords={chords} onChange={onChange} />;
};
const open = (...initial: string[]) => renderWithIntl(<Strip initial={initial} />);
const box = () => screen.getByRole('combobox');
const chips = () => screen.getAllByTitle(/./).map((chip) => chip.textContent?.replace(' ×', ''));

beforeEach(() => onChange.mockReset());

describe('SongFormFieldsChords', () => {
  it.each(['Enter', ' ', ','])('adds what was typed on %p and empties the box', (key) => {
    open('Am');
    fireEvent.change(box(), { target: { value: ' F#m7 ' } });
    fireEvent.keyDown(box(), { key });
    expect(chips()).toEqual(['Am', 'F#m7']);
    expect(box()).toHaveValue('');
  });

  it('adds what was typed when the box loses focus', () => {
    open('Am');
    fireEvent.change(box(), { target: { value: 'G' } });
    fireEvent.blur(box());
    expect(chips()).toEqual(['Am', 'G']);
  });

  it.each(['', '   ', 'Am'])('adds nothing for %p', (value) => {
    open('Am');
    fireEvent.change(box(), { target: { value } });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('removes the chord that was clicked', () => {
    open('Am', 'G', 'F');
    fireEvent.click(screen.getByText('G'));
    expect(chips()).toEqual(['Am', 'F']);
  });
});

describe('parseChordsString', () => {
  it.each([
    ['Am, F,C ,, G', ['Am', 'F', 'C', 'G']],
    ['{G,e,"F#m7",C}', ['G', 'e', 'F#m7', 'C']],
    ['', []],
  ])('reads %p', (stored, expected) => {
    expect(parseChordsString(stored)).toEqual(expected);
  });
});
