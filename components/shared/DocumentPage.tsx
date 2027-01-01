import '@/app/design-tokens.css';

import Link from 'next/link';

import { themeFontClass } from './fonts.constants';
import { PublicHeader, type PublicHeaderProps } from './PublicHeader';
import { DocumentPageToc, type DocumentToc } from './DocumentPage.Toc';
import { DocumentSections } from './DocumentPage.Sections';

type Props = {
  header: PublicHeaderProps;
  title: string;
  /** What stands under the title: the lead or the "last updated" line. */
  lead: React.ReactNode;
  toc: DocumentToc;
  /** The sibling legal document. */
  other: { href: string; label: string };
  children: React.ReactNode;
};

/** Template of the public legal documents (design v2). */
export const DocumentPage = ({ header, title, lead, toc, other, children }: Props) => (
  <div className={`${themeFontClass} min-h-screen bg-[var(--paper)] text-[var(--ink)]`}>
    <PublicHeader {...header} />

    <DocumentSections>
      <div className="mx-auto grid max-w-[1040px] gap-x-14 px-5 pt-6 pb-16 lg:grid-cols-[200px_minmax(0,640px)] lg:grid-rows-[auto_1fr] lg:px-[72px] lg:pt-12">
        <div className="lg:col-start-2">
          <h1 className="mb-2.5 font-[family-name:var(--serif)] text-[30px] leading-[1.1] font-normal tracking-[-0.025em] lg:text-[40px]">
            {title}
          </h1>
          {lead}
        </div>

        <div className="mt-4 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mt-0">
          <DocumentPageToc {...toc} other={other} />
        </div>

        <div className="lg:col-start-2">
          {children}
          <footer className="mt-8 border-t border-[var(--rule)] pt-4">
            <Link
              href={other.href}
              className="inline-flex min-h-11 items-center text-[13px] font-medium text-[var(--gold-2)]"
            >
              {other.label}
            </Link>
          </footer>
        </div>
      </div>
    </DocumentSections>
  </div>
);
