import { createTranslator } from 'next-intl';

import plMessages from '@/messages/pl.json';

import { buildMobileMeta, formatRepertoireDate } from './repertoire-row.helpers';

const t = createTranslator({ locale: 'pl', messages: plMessages, namespace: 'Repertoire' });

describe('repertoire subtitle (Polish plural)', () => {
  it.each([
    [1, '1 utwór w Twoim repertuarze'],
    [2, '2 utwory w Twoim repertuarze'],
    [4, '4 utwory w Twoim repertuarze'],
    [5, '5 utworów w Twoim repertuarze'],
    [12, '12 utworów w Twoim repertuarze'],
    [22, '22 utwory w Twoim repertuarze'],
  ])('%i -> "%s"', (count, expected) => {
    expect(t('subtitle', { count })).toBe(expected);
  });

  it('shows "N z M utworów" while a filter is on', () => {
    expect(t('subtitleFiltered', { shown: 3, total: 8 })).toBe('3 z 8 utworów');
    expect(t('subtitleFiltered', { shown: 0, total: 1 })).toBe('0 z 1 utworu');
  });
});

describe('repertoire row helpers', () => {
  it('formats dates in Polish and English', () => {
    expect(formatRepertoireDate('2026-12-05T12:00:00Z', 'pl')).toBe('5 gru 2026');
    expect(formatRepertoireDate('2026-12-05T12:00:00Z', 'en')).toBe('Dec 5, 2026');
  });

  it('drops missing parts of the mobile meta line', () => {
    expect(buildMobileMeta('Oasis', '5 gru 2026')).toBe('Oasis · 5 gru 2026');
    expect(buildMobileMeta(null, '5 gru 2026')).toBe('5 gru 2026');
    expect(buildMobileMeta(null, null)).toBe('');
  });
});
