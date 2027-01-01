/** The two sections a new teacher reads before writing in: the path to an account, and the short answers. */
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import en from '@/messages/en.json';
import pl from '@/messages/pl.json';
import { LandingFaq } from './LandingFaq';
import { LandingGettingStarted } from './LandingGettingStarted';

describe('LandingGettingStarted', () => {
  it('lists the three steps in order under the #getting-started anchor', async () => {
    const { container } = await render(<LandingGettingStarted />);

    expect(container.querySelector('#getting-started')).not.toBeNull();
    const steps = within(screen.getByRole('list')).getAllByRole('heading', { level: 3 });
    expect(steps.map((h) => h.textContent)).toEqual([
      'Leave your details',
      'You get a teacher account',
      'Add students and a first lesson',
    ]);
  });

  it('sends the visitor to the contact form, with the same words as the final call to action', async () => {
    await render(<LandingGettingStarted />);

    const link = screen.getByRole('link', { name: en.Landing.finalCta.getStarted });
    expect(link).toHaveAttribute('href', '/for-teachers');
  });

  it('promises no reply time and no list import: neither is decided or built', async () => {
    const { container } = await render(<LandingGettingStarted />);

    expect(container.textContent).not.toMatch(/\b(hours?|days?|import)\b/i);
  });
});

describe('LandingFaq', () => {
  it('shows six questions, each with its answer open on the page', async () => {
    const { container } = await render(<LandingFaq />);

    expect(container.querySelector('#faq')).not.toBeNull();
    expect(container.querySelectorAll('dt')).toHaveLength(6);
    const answers = Array.from(container.querySelectorAll('dd'));
    expect(answers).toHaveLength(6);
    for (const answer of answers) expect(answer).toBeVisible();
    expect(screen.getByText('What does it cost?')).toBeInTheDocument();
  });

  it('links to the beta notice the answers come from', async () => {
    await render(<LandingFaq />);

    expect(screen.getByRole('link', { name: /beta notice/i })).toHaveAttribute('href', '/beta');
  });

  it('has the same questions in Polish and English', () => {
    const keys = (faq: Record<string, string>) => Object.keys(faq).sort();

    expect(keys(pl.Landing.faq)).toEqual(keys(en.Landing.faq));
    expect(keys(pl.Landing.gettingStarted)).toEqual(keys(en.Landing.gettingStarted));
  });
});
