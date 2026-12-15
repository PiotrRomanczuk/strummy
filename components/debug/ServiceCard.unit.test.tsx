import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';
import plMessages from '@/messages/pl.json';
import type { ServiceCheck, ServiceStatus } from '@/types/health';
import { ServiceCard } from './ServiceCard';
import { ServicesListMobile } from './ServicesGrid.Mobile';

const check = (name: string, status: ServiceStatus, extra: Partial<ServiceCheck> = {}) => ({
  name,
  status,
  checkedAt: '2026-12-09T18:24:05.000Z',
  ...extra,
});

const wrap = (ui: React.ReactElement) =>
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      {ui}
    </NextIntlClientProvider>
  );

describe('ServiceCard', () => {
  it.each([
    ['healthy', 'Sprawna', 'border-[var(--rule)]'],
    ['degraded', 'Spowolniona', 'border-[var(--gold)]'],
    ['error', 'Błąd', 'border-[var(--danger)]'],
    ['unconfigured', 'Nieskonfigurowana', 'bg-[var(--paper)]'],
  ] as const)('shows the Polish label and frame for %s', (status, label, frame) => {
    wrap(<ServiceCard check={check('Usługa', status, { latencyMs: 1812 })} />);

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByTestId('service-card')).toHaveClass(frame);
    expect(screen.getByText(/1,8 s/)).toBeInTheDocument();
  });

  it('offers details only when the check has some', () => {
    const { unmount } = wrap(<ServiceCard check={check('A', 'healthy')} />);
    expect(screen.queryByRole('button', { name: 'Szczegóły' })).not.toBeInTheDocument();
    unmount();

    wrap(<ServiceCard check={check('A', 'healthy', { details: { models: 3 } })} />);
    expect(screen.getByRole('button', { name: 'Szczegóły' })).toBeInTheDocument();
  });
});

describe('ServicesListMobile', () => {
  it('lists problems before healthy services', () => {
    wrap(
      <ServicesListMobile
        services={[
          check('Baza', 'healthy'),
          check('Poczta', 'degraded'),
          check('Zdalna', 'error'),
          check('Ollama', 'unconfigured'),
        ]}
      />
    );

    const names = screen.getAllByTestId('service-row').map((row) => row.textContent);
    expect(names).toEqual(['Zdalna', 'Poczta', 'Ollama', 'Baza']);
  });
});
