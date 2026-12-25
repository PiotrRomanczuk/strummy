import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { DocumentPage } from '@/components/shared/DocumentPage';
import { DocumentSection } from '@/components/shared/DocumentPage.Sections';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

const CONTACT = 'p.romanczuk@gmail.com';

/** Section ids in `BetaNotice.*` and how many paragraphs each one has. */
const SECTIONS = [
  { id: 'meaning', paragraphs: 3 },
  { id: 'stored', paragraphs: 4 },
  { id: 'where', paragraphs: 2 },
  { id: 'minors', paragraphs: 2 },
  { id: 'delete', paragraphs: 2 },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('BetaNotice');
  return { title: t('metaTitle'), description: t('metaDescription') };
}

export default async function BetaNoticePage() {
  const [t, doc, { user }] = await Promise.all([
    getTranslations('BetaNotice'),
    getTranslations('BetaDocument'),
    getUserWithRolesSSR(),
  ]);

  return (
    <DocumentPage
      header={{ isSignedIn: !!user, showDemo: false }}
      title={t('title')}
      lead={<p className="text-[15px] leading-relaxed text-[var(--ink-3)]">{t('intro')}</p>}
      toc={{
        label: doc('toc'),
        mobileLabel: doc('tocCount', { count: SECTIONS.length }),
        items: SECTIONS.map(({ id }) => ({ id, title: t(`${id}.heading`) })),
      }}
      other={{ href: '/privacy', label: doc('privacy') }}
    >
      {SECTIONS.map(({ id, paragraphs }) => (
        <DocumentSection key={id} id={id} heading={t(`${id}.heading`)}>
          {Array.from({ length: paragraphs }, (_, index) => (
            <p key={index}>{t(`${id}.p${index + 1}`, { contact: CONTACT })}</p>
          ))}
        </DocumentSection>
      ))}

      <p className="mt-8 text-[13px] leading-relaxed text-[var(--ink-4)]">
        {t.rich('questions', {
          contact: CONTACT,
          mail: (chunks) => (
            <a href={`mailto:${CONTACT}`} className="text-[var(--ink-2)] underline">
              {chunks}
            </a>
          ),
        })}
      </p>
    </DocumentPage>
  );
}
