import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { createTranslator } from 'next-intl';

import plMessages from '@/messages/pl.json';
import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { LabPagination } from './LabPagination';

const base = { basePath: '/lab/songs', params: {}, page: 1, pageSize: 50, total: 5 };

describe('LabPagination', () => {
  it('counts what the list holds: rows by default, songs and tabs on request', async () => {
    const { unmount } = await renderServerTree(LabPagination(base));
    expect(screen.getByText(/5 rows/)).toBeInTheDocument();
    unmount();

    const songs = await renderServerTree(LabPagination({ ...base, unit: 'songs' }));
    expect(screen.getByText(/5 songs/)).toBeInTheDocument();
    songs.unmount();

    await renderServerTree(LabPagination({ ...base, unit: 'tabs' }));
    expect(screen.getByText(/5 tabs/)).toBeInTheDocument();
  });

  it('links to the next page only when there is one', async () => {
    await renderServerTree(LabPagination({ ...base, total: 120, unit: 'songs' }));
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/lab/songs?page=2');
    expect(screen.queryByRole('link', { name: 'Previous' })).not.toBeInTheDocument();
  });
});

describe('Polish plurals of Lab.count', () => {
  const t = createTranslator({ locale: 'pl', messages: plMessages, namespace: 'Lab.count' });

  it.each([
    ['rows', 1, '1 wiersz'],
    ['rows', 3, '3 wiersze'],
    ['rows', 5, '5 wierszy'],
    ['songs', 1, '1 utwór'],
    ['songs', 2, '2 utwory'],
    ['songs', 12, '12 utworów'],
    ['tabs', 1, '1 tab'],
    ['tabs', 22, '22 taby'],
    ['tabs', 5, '5 tabów'],
  ] as const)('%s × %i', (key, count, expected) => {
    expect(t(key, { count }).replace(/\s/g, ' ')).toBe(expected.replace(/\s/g, ' '));
  });
});
