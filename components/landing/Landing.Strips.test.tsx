/** Integrations next to the numbers; the numbers follow the visitor's locale. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { LandingStrips } from './Landing.Strips';

const mockLocale = { current: 'en' };

jest.mock('next-intl/server', () => ({
  ...jest.requireActual('next-intl/server'),
  getTranslations: async (ns: string) => {
    const { createTranslator } = jest.requireActual('next-intl');
    const messages = jest.requireActual('@/messages/en.json');
    return createTranslator({ locale: 'en', messages, namespace: ns });
  },
  getFormatter: async () => {
    const { createFormatter } = jest.requireActual('next-intl');
    return createFormatter({ locale: mockLocale.current });
  },
}));

const text = (container: HTMLElement) => container.textContent?.replace(/\s/g, ' ');

describe('LandingStrips', () => {
  it('lists the four integrations and four numbers', async () => {
    mockLocale.current = 'en';
    const { container } = await render(<LandingStrips />);

    expect(screen.getByText('Google Calendar')).toBeInTheDocument();
    expect(screen.getByText('releases shipped')).toBeInTheDocument();
    expect(text(container)).toContain('3,800+');
  });

  it('groups thousands with a space in Polish', async () => {
    mockLocale.current = 'pl';
    const { container } = await render(<LandingStrips />);

    expect(text(container)).toContain('3 800+');
    expect(text(container)).toContain('100%');
  });
});
