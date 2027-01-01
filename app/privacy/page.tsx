import type { Metadata } from 'next';
import Link from 'next/link';

import { DocumentPage } from '@/components/shared/DocumentPage';
import { DocumentSection } from '@/components/shared/DocumentPage.Sections';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { CONTACT, LAST_UPDATED, SECTIONS, type PolicySection } from './privacy.data';

export const metadata: Metadata = {
  title: 'Polityka prywatności — Strummy',
  description: 'Jakie dane zbiera Strummy, na jakiej podstawie prawnej i jak z nich skorzystać.',
};

const SectionBody = ({ body, isList }: PolicySection) =>
  isList ? (
    <ul className="list-disc space-y-2 pl-5">
      {body.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  ) : (
    body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)
  );

const LastUpdated = () => (
  <p className="text-[13px] leading-relaxed text-[var(--ink-3)]">
    <span className="font-[family-name:var(--mono)]">Ostatnia aktualizacja: {LAST_UPDATED}.</span>{' '}
    Zobacz też{' '}
    <Link href="/beta" className="text-[var(--gold-2)] underline underline-offset-2">
      informację o becie
    </Link>{' '}
    — opisuje w prostych słowach, czym jest Strummy w tej fazie.
  </p>
);

export default async function PrivacyPolicyPage() {
  const { user } = await getUserWithRolesSSR();

  return (
    <DocumentPage
      header={{
        isSignedIn: !!user,
        showDemo: false,
        fixedLanguage: { code: 'PL', hint: 'Polityka prywatności jest dostępna tylko po polsku' },
      }}
      title="Polityka prywatności"
      lead={<LastUpdated />}
      toc={{
        label: 'Na tej stronie',
        mobileLabel: `Na tej stronie · ${SECTIONS.length} sekcji`,
        items: SECTIONS.map(({ id, heading }) => ({ id, title: heading })),
      }}
      other={{ href: '/beta', label: 'Informacja o becie →' }}
    >
      <div lang="pl">
        {SECTIONS.map((section) => (
          <DocumentSection key={section.id} id={section.id} heading={section.heading}>
            <SectionBody {...section} />
          </DocumentSection>
        ))}

        <p className="mt-8 text-[13px] leading-relaxed text-[var(--ink-4)]">
          Pytania kieruj na{' '}
          <a href={`mailto:${CONTACT}`} className="text-[var(--ink-2)] underline">
            {CONTACT}
          </a>
          .
        </p>
      </div>
    </DocumentPage>
  );
}
