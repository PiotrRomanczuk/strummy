import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import messages from '@/messages/pl.json';
import { Footer } from './ForTeachersPage.Footer';

// The owner has given no number yet; this is the form's example one.
jest.mock('../teacher-lead-form.constants', () => ({ FOR_TEACHERS_PHONE: '+48 600 100 200' }));

describe('Footer with a phone number configured', () => {
  it('offers a call to the number without its spaces', () => {
    render(
      <NextIntlClientProvider locale="pl" messages={messages}>
        <Footer />
      </NextIntlClientProvider>
    );

    const link = screen.getByRole('link', { name: /Wolisz zadzwonić\?.*\+48 600 100 200/ });
    expect(link).toHaveAttribute('href', 'tel:+48600100200');
  });
});
