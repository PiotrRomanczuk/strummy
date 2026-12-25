import { renderNotificationHtml } from '@/lib/email/render-notification';
import { getNotificationSubject } from '@/lib/services/notification-helpers';

import { renderBillingTemplate } from './billing';

const OLD_ENV = process.env;
beforeEach(() => {
  process.env = { ...OLD_ENV, NEXT_PUBLIC_APP_URL: 'https://app.example.com' };
});
afterAll(() => {
  process.env = OLD_ENV;
});

const SALE = { itemName: 'Pakiet 4', amount: '480,00 zł', dueDate: '8.01.2027' };

const render = (type: string, data: Record<string, unknown>, locale: 'pl' | 'en' = 'pl') => {
  const html = renderBillingTemplate(type, data, 'Anna Nowak', locale) ?? '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return {
    html,
    text: doc.body.textContent ?? '',
    links: [...doc.querySelectorAll('.btn-a')].map((a) => a.getAttribute('href')),
  };
};

describe('payment mail', () => {
  it('says what to pay, by when, and leads to the payment link', () => {
    const { text, links } = render('payment_requested', {
      ...SALE,
      paymentUrl: 'https://pay.example.com/x',
    });
    for (const value of ['Anna Nowak', 'Pakiet 4', '480,00 zł', '8.01.2027']) {
      expect(text).toContain(value);
    }
    expect(links).toEqual(['https://pay.example.com/x']);
    expect(text).not.toContain('Dane do przelewu');
  });

  it('shows the transfer details line by line, as text, when there is no link', () => {
    const { html, text, links } = render('payment_requested', {
      ...SALE,
      transferInstructions: 'Konto: 11 2222\nTytuł: <b>lekcje</b>',
    });
    expect(html).toContain(
      'white-space: pre-line;">Konto: 11 2222\nTytuł: &lt;b&gt;lekcje&lt;/b&gt;'
    );
    expect(text).toContain('Zapłać przelewem');
    expect(links).toEqual(['https://app.example.com/dashboard/billing']);
  });

  it('gives the time of a first lesson, and no page to open to somebody without an account', () => {
    const { text, links } = render('payment_requested', {
      ...SALE,
      itemName: 'Pierwsza lekcja',
      lessonAt: 'sobota, 2 stycznia 2027, 16:00',
      hasNoAccount: true,
      transferInstructions: 'Konto: 11 2222',
    });
    expect(text).toContain('sobota, 2 stycznia 2027, 16:00');
    expect(text).toContain('Konto: 11 2222');
    expect(links).toEqual([]);
    expect(render('payment_requested', SALE).text).not.toContain('Lekcja');
  });

  it('sends the payer to the teacher when neither is known', () => {
    expect(render('payment_requested', SALE).text).toContain('ustal z nauczycielem');
  });

  it('tells a parent whose lessons these are and opens that child', () => {
    const { text, links } = render('payment_requested', {
      ...SALE,
      guardianFor: 'Ola',
      studentId: 'child-1',
    });
    expect(text).toContain('Ola');
    expect(links).toEqual(['https://app.example.com/dashboard/billing?child=child-1']);
  });

  it('the reminder says that the date has passed', () => {
    expect(render('payment_reminder', SALE).text).toContain('Minął termin płatności');
    expect(render('payment_reminder', SALE, 'en').text).toContain('The payment date has passed');
  });

  it('has no button without an app address', () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE;
    expect(render('payment_requested', SALE).links).toEqual([]);
  });
});

it('tells the teacher who has paid', () => {
  const { text, links } = render('payment_received', { ...SALE, studentName: 'Ola Kos' });
  expect(text).toContain('Ola Kos');
  expect(text).toContain('480,00 zł');
  expect(links).toEqual(['https://app.example.com/dashboard/billing']);
});

it('says how many paid lessons are left, also below zero', () => {
  expect(render('credits_low', { lessonsLeft: 1 }).text).toContain('Pozostałe opłacone lekcje: 1');
  expect(render('credits_low', { lessonsLeft: -1 }).text).toContain('lekcje: -1');
});

it('says until when the package is valid and how many lessons would be lost', () => {
  const data = { itemName: 'Pakiet 4', lastDay: '8.01.2027', lessonsLeft: 3 };
  const student = render('package_expiring', data);
  for (const value of ['Anna Nowak', 'Pakiet 4', '8.01.2027', 'Niewykorzystane lekcje', '3']) {
    expect(student.text).toContain(value);
  }
  expect(student.links).toEqual(['https://app.example.com/dashboard/billing']);

  const parent = render(
    'package_expiring',
    { ...data, guardianFor: 'Ola', studentId: 'c-1' },
    'en'
  );
  expect(parent.text).toContain('Ola');
  expect(parent.text).toContain('Your package expires soon');
  expect(parent.links).toEqual(['https://app.example.com/dashboard/billing?child=c-1']);
});

it('leaves other types to the other templates', () => {
  expect(renderBillingTemplate('lesson_recap', {}, 'Anna')).toBeNull();
  expect(
    renderNotificationHtml('credits_low', { lessonsLeft: 0 }, { full_name: 'Anna', email: null })
  ).toContain('Paid lessons left');
});

it.each([
  ['payment_requested', 'Do zapłaty: Pakiet 4', 'Payment due: Pakiet 4'],
  ['payment_reminder', 'Minął termin płatności: Pakiet 4', 'Overdue: Pakiet 4'],
  ['payment_received', 'Wpłata: Ola Kos, 480,00 zł', 'Payment received: Ola Kos, 480,00 zł'],
  ['credits_low', 'Kończą się opłacone lekcje', 'Your paid lessons are running out'],
  ['package_expiring', 'Karnet ważny do 5.01.2027: Pakiet 4', 'Valid until 5.01.2027: Pakiet 4'],
] as const)('%s has a subject in both languages', (type, pl, en) => {
  const data = { ...SALE, studentName: 'Ola Kos', lastDay: '5.01.2027' };
  expect(getNotificationSubject(type, data, 'pl')).toBe(pl);
  expect(getNotificationSubject(type, data, 'en')).toBe(en);
});
