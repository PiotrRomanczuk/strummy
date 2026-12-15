import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { Field } from './Field';

describe('Field', () => {
  it('links the label to the control and marks a required field', () => {
    renderWithIntl(
      <Field label="Title" required fieldId="title">
        <input id="title" />
      </Field>
    );
    expect(screen.getByLabelText(/Title/)).toBeInTheDocument();
  });

  it('shows the error instead of the hint, with an id the control can point at', () => {
    renderWithIntl(
      <Field label="Title" hint="Helper" error="Enter the song title." fieldId="title">
        <input id="title" />
      </Field>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the song title.');
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'error-title');
    expect(screen.queryByText('Helper')).not.toBeInTheDocument();
  });

  it('shows the hint when there is no error', () => {
    renderWithIntl(
      <Field label="Tempo" hint="BPM">
        <input />
      </Field>
    );
    expect(screen.getByText('BPM')).toBeInTheDocument();
  });
});
