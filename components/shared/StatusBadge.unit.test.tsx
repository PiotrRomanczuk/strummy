import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import plMessages from '@/messages/pl.json';
import { STATUS_TONE_CLASSES, type StatusTone } from '@/lib/utils/status-dictionary';
import { StatusBadge } from './StatusBadge';
import { DomainStatusBadge } from './StatusBadge.Domain';

const TONES: StatusTone[] = ['neutral', 'info', 'gold', 'ok', 'danger'];
const firstClass = (tone: StatusTone) => STATUS_TONE_CLASSES[tone].split(' ')[0];

describe('StatusBadge', () => {
  it.each(TONES)('renders tone %s', (tone) => {
    render(<StatusBadge status="x" tone={tone} />);
    const el = screen.getByText('x');
    expect(el.className).toContain('rounded-full');
    expect(el.className).toContain('dark:text-');
  });

  it('keeps the legacy styleMap / labelMap call', () => {
    render(<StatusBadge status="a" styleMap={{ a: 'text-red-500' }} labelMap={{ a: 'Alfa' }} />);
    expect(screen.getByText('Alfa').className).toContain('text-red-500');
  });

  it('unknown status without a map is neutral and shows the raw value', () => {
    render(<StatusBadge status="mystery" styleMap={{}} />);
    expect(screen.getByText('mystery').className).toContain(firstClass('neutral'));
  });
});

describe('DomainStatusBadge', () => {
  const wrap = (ui: React.ReactElement) =>
    render(
      <NextIntlClientProvider locale="pl" messages={plMessages}>
        {ui}
      </NextIntlClientProvider>
    );

  it('shows the translated label with the dictionary tone', () => {
    wrap(<DomainStatusBadge group="lesson" status="COMPLETED" />);
    expect(screen.getByText('Zakończona').className).toContain(firstClass('ok'));
  });

  it('unknown status shows the raw value in neutral', () => {
    wrap(<DomainStatusBadge group="lesson" status="WEIRD" />);
    expect(screen.getByText('WEIRD').className).toContain(firstClass('neutral'));
  });
});
