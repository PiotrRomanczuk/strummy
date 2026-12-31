import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import messages from '@/messages/en.json';
import { TeacherLeadSuccess } from './TeacherLeadForm.Success';

jest.mock('./teacher-lead-form.constants', () => ({ FOR_TEACHERS_DEMO_OFFERED: false }));

describe('TeacherLeadSuccess without a demo on offer', () => {
  it('thanks the teacher and links nowhere', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <TeacherLeadSuccess />
      </NextIntlClientProvider>
    );

    expect(screen.getByRole('status')).toHaveTextContent('Thank you.');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
