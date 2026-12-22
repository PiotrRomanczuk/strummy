/** The four music blocks of a theory chapter, in Polish. */
import { fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';

import { chapterBlock } from './chapter-blocks.helpers';
import { ChapterBlockView } from './ChapterBlockView';

const renderBlock = (language: string, text: string) => {
  const block = chapterBlock(language, text);
  if (!block) throw new Error(`not a ${language} block: ${text}`);
  return renderPolish(<ChapterBlockView block={block} />);
};

describe('bars', () => {
  const twelve = 'keys: A, E, G\nI I I I | IV IV I I | V IV I V';

  it('shows the chords of the first key, one bar each', () => {
    renderBlock('bars', twelve);
    const bars = within(screen.getByTestId('theory-bars')).getAllByRole('listitem');
    expect(bars).toHaveLength(12);
    expect(bars[8]).toHaveAccessibleName('Takt 9');
    expect(bars.map((bar) => bar.textContent?.replace(/^\d+/, ''))).toEqual([
      'AI',
      'AI',
      'AI',
      'AI',
      'DIV',
      'DIV',
      'AI',
      'AI',
      'EV',
      'DIV',
      'AI',
      'EV',
    ]);
  });

  it('switches key, and writes B as H in Polish', () => {
    renderBlock('bars', twelve);
    expect(screen.getByText('Tonacja')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'E' }));
    expect(screen.getByRole('button', { name: 'E' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('listitem', { name: 'Takt 9' })).toHaveTextContent('9HV');
  });

  it('shows degrees alone, and no switch, when the block names no key', () => {
    renderBlock('bars', 'I IV V I');
    expect(screen.queryByText('Tonacja')).not.toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: 'Takt 2' })).toHaveTextContent('2IV');
  });
});

describe('chord', () => {
  it('draws one diagram per chord, named', () => {
    renderBlock('chord', 'A x02220\nAm x02210\nA7 x02020');
    const figure = screen.getByTestId('theory-chords');
    expect(within(figure).getAllByRole('img')).toHaveLength(3);
    expect(within(figure).getByText('Am')).toBeInTheDocument();
  });

  it('names B as H and Bb as B in Polish', () => {
    renderBlock('chord', 'B7 x21202\nBb x13331');
    const figure = screen.getByTestId('theory-chords');
    expect(within(figure).getByText('H7')).toBeInTheDocument();
    expect(within(figure).getByText('B')).toBeInTheDocument();
    expect(within(figure).queryByText('B7')).not.toBeInTheDocument();
  });
});

describe('strum', () => {
  it('reads the pattern out, counts the bar and dims the misses', () => {
    renderBlock('strum', '4/4\nD - D - D U - U');
    const figure = screen.getByTestId('theory-strum');
    expect(within(figure).getByRole('img')).toHaveAccessibleName(
      'Bicie: dół – dół – dół góra – góra'
    );
    expect(figure).toHaveTextContent('1i2i3i4i');
    expect(figure.querySelectorAll('[data-hit="false"]')).toHaveLength(3);
  });

  it('leaves the count out when the metre does not say how to count the slots', () => {
    renderBlock('strum', 'D U D');
    expect(screen.getByTestId('theory-strum')).not.toHaveTextContent(/\d/);
  });
});

describe('check', () => {
  it('keeps the answer back until asked', () => {
    renderBlock('check', 'Jesteś w 9. takcie bluesa w E. Jaki akord grasz?\n---\nH7.');
    const check = screen.getByRole('complementary', { name: 'Sprawdź się' });
    expect(within(check).getByText(/Jaki akord grasz/)).toBeInTheDocument();
    expect(within(check).queryByText('H7.')).not.toBeInTheDocument();
    fireEvent.click(within(check).getByRole('button', { name: 'Pokaż odpowiedź' }));
    expect(within(check).getByText('H7.')).toBeInTheDocument();
    expect(within(check).queryByRole('button')).not.toBeInTheDocument();
  });
});
