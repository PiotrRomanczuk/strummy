import Link from 'next/link';

type Props = {
  title: string;
  subtitle: string;
  chordMapHref?: string;
  chordMapLabel: string;
};

/** Page title, count line and the optional chord-map link (design v2 1a). */
export const RepertoireHeader = ({ title, subtitle, chordMapHref, chordMapLabel }: Props) => (
  <div className="ui-page-head mb-5">
    <div>
      <h1 className="m-0 font-[family-name:var(--serif)] text-[30px] font-medium italic tracking-[-0.02em]">
        {title}
      </h1>
      <p className="mb-0 mt-1 text-sm text-[var(--ink-3)]">{subtitle}</p>
    </div>
    {chordMapHref && (
      <Link
        href={chordMapHref}
        className="text-sm font-medium text-[var(--gold-2)] no-underline hover:underline"
      >
        {chordMapLabel}
      </Link>
    )}
  </div>
);
