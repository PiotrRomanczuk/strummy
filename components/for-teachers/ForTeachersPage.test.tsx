import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import messages from '@/messages/pl.json';
import { ForTeachersPage } from './ForTeachersPage';

jest.mock('@/components/layout/LanguageToggle', () => ({
  LanguageToggle: () => null,
}));
// The form has its own tests; here only its place on the page matters.
jest.mock('./TeacherLeadForm', () => ({
  TeacherLeadForm: () => <div data-testid="lead-form" />,
}));

const renderPage = (isDemoOffered = true) =>
  render(
    <NextIntlClientProvider locale="pl" messages={messages}>
      <ForTeachersPage isSignedIn={false} showLanguage isDemoOffered={isDemoOffered} />
    </NextIntlClientProvider>
  );

const demoLinks = (container: HTMLElement) =>
  container.querySelectorAll('a[href="/sign-in?demo=true"]');

describe('ForTeachersPage', () => {
  it('has one title and a main button that goes to the form', () => {
    renderPage();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Uczę gitary i zrobiłem to dla siebie. Pokażę Ci w 20 minut, online.'
    );
    expect(screen.getByTestId('for-teachers-book')).toHaveAttribute('href', '#umow');
    expect(screen.getByTestId('lead-form').closest('#umow')).not.toBeNull();
  });

  it('puts the form right after the opening section in the source', () => {
    renderPage();
    const form = screen.getByTestId('lead-form');
    const after = Node.DOCUMENT_POSITION_FOLLOWING;

    expect(screen.getByTestId('for-teachers-book').compareDocumentPosition(form)).toBe(after);
    expect(
      form.compareDocumentPosition(screen.getByRole('heading', { level: 2, name: /Trzy rzeczy/ }))
    ).toBe(after);
  });

  it('leaves the main landmark to the app shell and keeps the footer outside the page grid', () => {
    const { container } = renderPage();

    expect(container.querySelector('main')).toBeNull();
    expect(container.querySelector('footer')?.parentElement).toBe(container);
  });

  it('keeps sign-in and the demo out of the header', () => {
    renderPage();

    expect(screen.queryByTestId('public-signin')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-demo')).not.toBeInTheDocument();
  });

  it.each(['Po lekcji', 'Utwory ucznia', 'Zadanie domowe'])(
    'shows "%s" with a described picture',
    (name) => {
      renderPage();
      const card = screen.getByRole('heading', { level: 3, name }).closest('article')!;

      expect(within(card).getByRole('img').getAttribute('alt')).toBeTruthy();
    }
  );

  it('shows what the student sees', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 2, name: 'Co widzi uczeń' })).toBeInTheDocument();
    expect(screen.getByText('Termin następnej lekcji.')).toBeInTheDocument();
  });

  it('lists the five beta points in order', () => {
    renderPage();
    const beta = screen.getByTestId('for-teachers-beta');

    expect(
      within(beta)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent)
    ).toEqual(['Kto już używa', 'Jak zaczynamy', 'Ile kosztuje', 'O co proszę', 'Ograniczenia']);
    expect(within(beta).getByText('Za darmo w czasie testów.')).toBeInTheDocument();
  });

  it('makes none of the claims the plan bans', () => {
    const { container } = renderPage();
    const limits = screen.getByRole('heading', { name: 'Ograniczenia' }).closest('article')!;
    const elsewhere = container.textContent!.replace(limits.textContent!, '');

    // Sync and invoicing may only be named as what is missing.
    for (const banned of [/kalendarz/i, /synchroniz/i, /faktur/i]) {
      expect(elsewhere).not.toMatch(banned);
    }
    for (const banned of [
      /raport/i,
      /\bAI\b/,
      /sztuczn\S+ inteligencj/i,
      /wszystkie funkcje/i,
      /\d+\s*(wydań|wydania|testów|testy)/i,
      /zniżk|rabat/i,
      /\d+\s*(zł|PLN|€)/i,
      /po (zakończeniu )?test(ach|ów)/i,
    ]) {
      expect(container.textContent).not.toMatch(banned);
    }
  });

  it('offers the demo below the form and in the closing band', () => {
    const { container } = renderPage();

    expect(screen.getByTestId('for-teachers-demo-link')).toHaveAttribute(
      'href',
      '/sign-in?demo=true'
    );
    expect(demoLinks(container)).toHaveLength(2);
  });

  it('drops the demo link when the demo is not offered', () => {
    const { container } = renderPage(false);

    expect(screen.queryByTestId('for-teachers-demo-link')).not.toBeInTheDocument();
    expect(demoLinks(container)).toHaveLength(0);
  });

  it('asks nobody to call while no number is configured', () => {
    renderPage();

    expect(screen.queryByText(/Wolisz zadzwonić/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'O becie' })).toHaveAttribute('href', '/beta');
    expect(screen.getByRole('link', { name: 'Prywatność' })).toHaveAttribute('href', '/privacy');
  });
});
