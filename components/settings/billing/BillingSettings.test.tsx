import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';
import type { LessonPackage } from '@/lib/services/billing/billing-queries';

import { BillingSettings } from './BillingSettings';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

const mockSavePackage = jest.fn();
const mockSetActive = jest.fn();
const mockSaveSettings = jest.fn();
jest.mock('@/app/actions/billing-settings', () => ({
  saveLessonPackage: (...args: unknown[]) => mockSavePackage(...args),
  setLessonPackageActive: (...args: unknown[]) => mockSetActive(...args),
  saveBillingSettings: (...args: unknown[]) => mockSaveSettings(...args),
}));

const pkg = (over: Partial<LessonPackage>): LessonPackage => ({
  id: 'p1',
  name: 'Karnet 4 lekcje',
  lessonCount: 4,
  priceCents: 48000,
  validDays: null,
  isActive: true,
  ...over,
});

const SETTINGS = {
  billingStartOn: '2026-12-01',
  paymentTermDays: 7,
  firstLessonPriceCents: 9950,
  transferInstructions: 'Konto: 11 2222',
};

const renderPage = (packages: LessonPackage[]) =>
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages} timeZone="Europe/Warsaw">
      <BillingSettings packages={packages} settings={SETTINGS} />
    </NextIntlClientProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockSavePackage.mockResolvedValue({ success: true });
  mockSetActive.mockResolvedValue({ success: true });
  mockSaveSettings.mockResolvedValue({ success: true });
});

describe('BillingSettings packages', () => {
  it('formats the price in złoty and marks a switched-off package', () => {
    renderPage([
      pkg({}),
      pkg({ id: 'p2', name: 'Karnet 8', lessonCount: 8, priceCents: 90000, isActive: false }),
    ]);
    expect(screen.getByText(/4 lekcje · 480,00\s*zł/)).toBeInTheDocument();
    expect(screen.getByText(/8 lekcji · 900,00\s*zł/)).toBeInTheDocument();
    expect(screen.getAllByText('Wyłączony')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Włącz' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wyłącz' })).toBeInTheDocument();
  });

  it('switches a package off and refreshes', async () => {
    renderPage([pkg({})]);
    await userEvent.click(screen.getByRole('button', { name: 'Wyłącz' }));
    expect(mockSetActive).toHaveBeenCalledWith('p1', false);
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  });

  it('switches an inactive package on', async () => {
    renderPage([pkg({ isActive: false })]);
    await userEvent.click(screen.getByRole('button', { name: 'Włącz' }));
    expect(mockSetActive).toHaveBeenCalledWith('p1', true);
  });

  it('shows a save error when switching fails', async () => {
    mockSetActive.mockResolvedValue({ error: 'x' });
    renderPage([pkg({})]);
    await userEvent.click(screen.getByRole('button', { name: 'Wyłącz' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się zapisać');
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('shows the empty state, and its button opens the form', async () => {
    renderPage([]);
    expect(screen.getByText('Nie masz jeszcze żadnego karnetu')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: '+ Nowy karnet' });
    await userEvent.click(buttons[buttons.length - 1]);
    expect(screen.getByTestId('package-add-form')).toBeInTheDocument();
    expect(screen.queryByText('Nie masz jeszcze żadnego karnetu')).not.toBeInTheDocument();
  });

  it.each([
    ['480', 'zł'],
    ['480,50', 'zł'],
  ])('saves a valid price %s', async (price) => {
    renderPage([pkg({})]);
    await userEvent.click(screen.getByRole('button', { name: '+ Nowy karnet' }));
    await userEvent.type(screen.getByLabelText('Nazwa'), 'Nowy');
    await userEvent.type(screen.getByLabelText('Cena (zł)'), price);
    await userEvent.click(screen.getByRole('button', { name: 'Dodaj karnet' }));
    await waitFor(() => expect(mockSavePackage).toHaveBeenCalled());
    expect(mockSavePackage.mock.calls[0][0]).toMatchObject({ name: 'Nowy', price });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the price error under the field and does not save', async () => {
    renderPage([pkg({})]);
    await userEvent.click(screen.getByRole('button', { name: '+ Nowy karnet' }));
    await userEvent.type(screen.getByLabelText('Nazwa'), 'Nowy');
    await userEvent.type(screen.getByLabelText('Cena (zł)'), '48o');
    await userEvent.click(screen.getByRole('button', { name: 'Dodaj karnet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Podaj cenę w złotych, np. 480 albo 480,50.'
    );
    expect(screen.getByLabelText('Cena (zł)')).toHaveAttribute('aria-invalid', 'true');
    expect(mockSavePackage).not.toHaveBeenCalled();
  });

  it('shows and saves how many days a package is valid', async () => {
    renderPage([pkg({ validDays: 60 })]);
    expect(screen.getByText(/ważny 60 dni od wpłaty/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edytuj' }));
    const field = screen.getByLabelText('Ważność (dni)');
    expect(field).toHaveValue(60);
    await userEvent.clear(field);
    await userEvent.type(field, '90{Enter}');
    await waitFor(() => expect(mockSavePackage).toHaveBeenCalled());
    expect(mockSavePackage.mock.calls[0][0]).toMatchObject({ id: 'p1', validDays: '90' });
  });

  it('opens the edit form in the row and closes it on cancel', async () => {
    renderPage([pkg({})]);
    await userEvent.click(screen.getByRole('button', { name: 'Edytuj' }));
    expect(screen.getByTestId('package-edit-form')).toBeInTheDocument();
    expect(screen.getByLabelText('Cena (zł)')).toHaveValue('480');
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByTestId('package-edit-form')).not.toBeInTheDocument();
  });
});

describe('BillingSettings terms', () => {
  it('saves and shows the confirmation in the footer', async () => {
    renderPage([pkg({})]);
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByRole('status')).toHaveTextContent('✓ Zapisano');
    expect(mockSaveSettings).toHaveBeenCalledWith({
      billingStartOn: '2026-12-01',
      paymentTermDays: '7',
      firstLessonPrice: '99,50',
      transferInstructions: 'Konto: 11 2222',
    });
  });

  it('does not save a first-lesson price that is not an amount', async () => {
    renderPage([pkg({})]);
    const price = screen.getByLabelText('Cena pierwszej lekcji (zł)');
    await userEvent.clear(price);
    await userEvent.type(price, '99o');
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Podaj cenę w złotych');
    expect(price).toHaveAttribute('aria-invalid', 'true');
    expect(mockSaveSettings).not.toHaveBeenCalled();
  });

  it('shows an error when saving fails', async () => {
    mockSaveSettings.mockResolvedValue({ error: 'x' });
    renderPage([pkg({})]);
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się zapisać');
  });
});
