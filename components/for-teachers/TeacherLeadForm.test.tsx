import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { TeacherLeadForm } from './TeacherLeadForm';
import { submitTeacherLead } from '@/app/actions/teacher-leads';
import messages from '@/messages/en.json';

jest.mock('@/app/actions/teacher-leads', () => ({
  submitTeacherLead: jest.fn(),
}));

const searchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useSearchParams: () => searchParams,
}));

const mockSubmit = submitTeacherLead as jest.MockedFunction<typeof submitTeacherLead>;

const renderForm = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <TeacherLeadForm />
    </NextIntlClientProvider>
  );

const fillRequired = () => {
  fireEvent.change(screen.getByTestId('lead-name'), { target: { value: 'Anna Kowalska' } });
  fireEvent.change(screen.getByTestId('lead-email'), { target: { value: 'anna@example.com' } });
};

const openMore = () => fireEvent.click(screen.getByTestId('lead-more'));
const submit = () => fireEvent.click(screen.getByTestId('lead-submit'));

describe('TeacherLeadForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    searchParams.forEach((_, key) => searchParams.delete(key));
  });

  it('submits name and email and shows the thank-you state', async () => {
    mockSubmit.mockResolvedValue({ success: true });
    renderForm();
    fillRequired();
    fireEvent.click(screen.getByTestId('lead-submit'));

    await waitFor(() => expect(screen.getByTestId('lead-success')).toBeInTheDocument());
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ fullName: 'Anna Kowalska', email: 'anna@example.com' })
    );
    // A called teacher has never been in the demo: the link offers it, not a way back.
    expect(screen.getByRole('link', { name: /See the sample studio/ })).toHaveAttribute(
      'href',
      '/sign-in?demo=true'
    );
  });

  it('asks to be contacted with only name and e-mail, without a consent box', async () => {
    mockSubmit.mockResolvedValue({ success: true });
    renderForm();
    expect(screen.queryByTestId('lead-consent')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fillRequired();
    submit();

    await waitFor(() => expect(screen.getByTestId('lead-success')).toBeInTheDocument());
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ wantsContact: true }));
  });

  it('asks when a showing suits, in view, and sends the answer', async () => {
    mockSubmit.mockResolvedValue({ success: true });
    renderForm();
    const time = screen.getByLabelText(messages.ForTeachers.form.time);
    expect(time).toBe(screen.getByTestId('lead-time'));
    expect(time).toBeVisible();
    expect(screen.getByTestId('lead-phone')).toBeVisible();
    fillRequired();
    fireEvent.change(time, { target: { value: 'Tuesday after 6 pm' } });
    submit();

    await waitFor(() => expect(mockSubmit).toHaveBeenCalled());
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ preferredTime: 'Tuesday after 6 pm' })
    );
  });

  it('keeps the rest closed until asked for, and never asks where they teach', () => {
    renderForm();
    const more = screen.getByTestId('lead-more');
    const panel = document.getElementById(more.getAttribute('aria-controls') as string);
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(panel).not.toBeVisible();

    openMore();

    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText(messages.ForTeachers.form.students.label)).toBeVisible();
    expect(screen.getByTestId('lead-pain')).toBeVisible();
    expect(screen.queryByText('Where do you teach?')).not.toBeInTheDocument();
    // The student count is the only choice left: no second select asks where.
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it('opens the section when an error appears and lets it be closed again', () => {
    renderForm();
    openMore();
    fireEvent.change(screen.getByTestId('lead-pain'), { target: { value: 'a'.repeat(1001) } });
    openMore();
    expect(screen.getByTestId('lead-more')).toHaveAttribute('aria-expanded', 'false');

    fireEvent.blur(screen.getByTestId('lead-pain'));
    expect(screen.getByTestId('lead-more')).toHaveAttribute('aria-expanded', 'true');

    openMore();
    expect(screen.getByTestId('lead-more')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('lead-pain')).not.toBeVisible();
  });

  it('opens a section closed over its error again on the next submit', () => {
    renderForm();
    fillRequired();
    openMore();
    fireEvent.change(screen.getByTestId('lead-pain'), { target: { value: 'a'.repeat(1001) } });
    submit();
    openMore();
    expect(screen.getByTestId('lead-pain')).not.toBeVisible();

    submit();

    expect(screen.getByTestId('lead-pain')).toBeVisible();
    expect(screen.getByTestId('lead-pain')).toHaveFocus();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('keeps every field at 16 px, the select too', () => {
    renderForm();
    openMore();
    const fields = ['lead-name', 'lead-email', 'lead-phone', 'lead-time', 'lead-pain'].map((id) =>
      screen.getByTestId(id)
    );
    fields.push(screen.getByRole('combobox'));

    for (const field of fields) {
      expect(field).toHaveClass('text-base');
      expect(field).not.toHaveClass('text-sm');
      expect(field).not.toHaveClass('md:text-sm');
    }
  });

  it('refuses a preferred time over 200 characters', () => {
    renderForm();
    fillRequired();
    fireEvent.change(screen.getByTestId('lead-time'), { target: { value: 'a'.repeat(201) } });
    submit();

    expect(screen.getByTestId('lead-time')).toHaveAccessibleDescription(
      messages.ForTeachers.validation.timeTooLong
    );
    expect(screen.getByTestId('lead-time')).toHaveFocus();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('reopens the closed section to show what is wrong inside it', () => {
    renderForm();
    fillRequired();
    openMore();
    fireEvent.change(screen.getByTestId('lead-pain'), { target: { value: 'a'.repeat(1001) } });
    openMore();
    expect(screen.getByTestId('lead-pain')).not.toBeVisible();

    submit();

    expect(screen.getByTestId('lead-more')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('lead-pain')).toHaveFocus();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('passes a filled honeypot through so the server can drop it', async () => {
    mockSubmit.mockResolvedValue({ success: true });
    renderForm();
    fillRequired();
    fireEvent.change(document.getElementById('lead-website') as HTMLInputElement, {
      target: { value: 'http://spam.example' },
    });
    fireEvent.click(screen.getByTestId('lead-submit'));

    await waitFor(() => expect(mockSubmit).toHaveBeenCalled());
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ website: 'http://spam.example' })
    );
  });

  it('carries the campaign source from the URL rather than a field', async () => {
    // The promo link is what knows where the visitor came from; asking them
    // would be both noise and unreliable.
    searchParams.set('utm_source', 'facebook-teachers');
    mockSubmit.mockResolvedValue({ success: true });
    renderForm();
    fillRequired();
    fireEvent.click(screen.getByTestId('lead-submit'));

    await waitFor(() => expect(mockSubmit).toHaveBeenCalled());
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'facebook-teachers' })
    );
  });

  it('renders the server error as translated copy, not a raw key', async () => {
    mockSubmit.mockResolvedValue({ error: 'errors.rateLimited' });
    renderForm();
    fillRequired();
    fireEvent.click(screen.getByTestId('lead-submit'));

    await waitFor(() =>
      expect(screen.getByText(messages.ForTeachers.errors.rateLimited)).toBeInTheDocument()
    );
    expect(screen.queryByTestId('lead-success')).not.toBeInTheDocument();
  });

  it('clears the error once the visitor starts correcting the form', async () => {
    mockSubmit.mockResolvedValue({ error: 'errors.generic' });
    renderForm();
    fillRequired();
    fireEvent.click(screen.getByTestId('lead-submit'));
    await waitFor(() =>
      expect(screen.getByText(messages.ForTeachers.errors.generic)).toBeInTheDocument()
    );

    fireEvent.change(screen.getByTestId('lead-email'), { target: { value: 'anna@fixed.com' } });
    expect(screen.queryByText(messages.ForTeachers.errors.generic)).not.toBeInTheDocument();
  });

  it('shows each validation message under its field and focuses the first one', () => {
    renderForm();
    fireEvent.change(screen.getByTestId('lead-name'), { target: { value: 'A' } });
    fireEvent.change(screen.getByTestId('lead-email'), { target: { value: 'anna@' } });
    fireEvent.click(screen.getByTestId('lead-submit'));

    const { validation } = messages.ForTeachers;
    expect(screen.getByTestId('lead-name')).toHaveAccessibleDescription(validation.nameRequired);
    expect(screen.getByTestId('lead-email')).toHaveAccessibleDescription(validation.emailInvalid);
    expect(screen.getByTestId('lead-name')).toHaveFocus();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('validates a filled field on blur and leaves an empty one alone', () => {
    renderForm();
    fireEvent.blur(screen.getByTestId('lead-name'));
    expect(screen.getByTestId('lead-name')).not.toHaveAttribute('aria-invalid');

    fireEvent.change(screen.getByTestId('lead-email'), { target: { value: 'anna@' } });
    fireEvent.blur(screen.getByTestId('lead-email'));
    expect(screen.getByTestId('lead-email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('locks the form while sending', () => {
    mockSubmit.mockReturnValue(new Promise(() => undefined));
    renderForm();
    fillRequired();
    fireEvent.click(screen.getByTestId('lead-submit'));

    expect(screen.getByTestId('lead-submit')).toHaveTextContent(
      messages.ForTeachers.form.submitting
    );
    expect(screen.getByTestId('lead-submit')).toBeDisabled();
    expect(screen.getByTestId('lead-name')).toBeDisabled();
  });

  it('keeps the typed data and offers a retry when the network fails', async () => {
    mockSubmit.mockRejectedValue(new Error('offline'));
    renderForm();
    fillRequired();
    fireEvent.click(screen.getByTestId('lead-submit'));

    await waitFor(() =>
      expect(screen.getByText(messages.ForTeachers.errors.generic)).toBeInTheDocument()
    );
    expect(screen.getByTestId('lead-submit')).toHaveTextContent(messages.ForTeachers.form.retry);
    expect(screen.getByTestId('lead-name')).toHaveValue('Anna Kowalska');
  });

  it('counts the free-text field and links the beta notice', () => {
    renderForm();
    openMore();
    fireEvent.change(screen.getByTestId('lead-pain'), { target: { value: 'abcd' } });

    expect(screen.getByTestId('lead-pain-count')).toHaveTextContent('4 / 1000');
    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(links).toContain('/beta');
  });
});
