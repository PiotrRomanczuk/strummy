import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { AITabs, getActiveAITab } from '@/components/ai/AITabs';

let mockPathname = '/dashboard/ai';
jest.mock('next/navigation', () => ({ usePathname: () => mockPathname }));

describe('getActiveAITab', () => {
  it.each([
    ['/dashboard/ai', 'tools'],
    ['/dashboard/ai/', 'tools'],
    ['/dashboard/ai/chat', 'chat'],
    ['/dashboard/ai/history', 'history'],
    ['/dashboard/lessons', null],
    [null, null],
  ])('%s -> %s', (path, expected) => {
    expect(getActiveAITab(path)).toBe(expected);
  });
});

describe('AITabs', () => {
  it('links the three screens and marks the one from the address', () => {
    mockPathname = '/dashboard/ai/chat';
    renderPolish(<AITabs />);
    expect(screen.getByRole('link', { name: 'Narzędzia' })).toHaveAttribute(
      'href',
      '/dashboard/ai'
    );
    expect(screen.getByRole('link', { name: 'Czat' })).toHaveAttribute(
      'href',
      '/dashboard/ai/chat'
    );
    expect(screen.getByRole('link', { name: 'Historia' })).toHaveAttribute(
      'href',
      '/dashboard/ai/history'
    );
    expect(screen.getByRole('link', { name: 'Czat' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Narzędzia' })).not.toHaveAttribute('aria-current');
  });

  it('lets a caller force the active tab', () => {
    mockPathname = '/somewhere/else';
    renderPolish(<AITabs active="history" />);
    expect(screen.getByRole('link', { name: 'Historia' })).toHaveAttribute('aria-current', 'page');
  });
});
