import '@/app/design-tokens.css';

import type { Metadata } from 'next';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { UnsubscribeCard } from './UnsubscribeCard';
import { resolveUnsubscribeView, type UnsubscribeSearchParams } from './unsubscribe.helpers';

interface UnsubscribePageProps {
  searchParams: Promise<UnsubscribeSearchParams>;
}

/** The mail link carries a signed token, so the address must not be indexed or cached by crawlers. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Where `/api/notifications/unsubscribe` leads. With the token of an e-mail link it
 * asks for confirmation; the button posts to that route, which makes the change and
 * redirects back here with the outcome. Public: the signed token is the permission,
 * the session only picks the buttons.
 */
export default async function UnsubscribePage({ searchParams }: UnsubscribePageProps) {
  const [params, { user }] = await Promise.all([searchParams, getUserWithRolesSSR()]);

  return (
    <main
      className={`${themeFontClass} flex min-h-screen flex-col items-center justify-center bg-[var(--ivory)] px-4 py-10 text-[var(--ink)]`}
    >
      <UnsubscribeCard view={resolveUnsubscribeView(params)} isSignedIn={!!user} />
    </main>
  );
}
