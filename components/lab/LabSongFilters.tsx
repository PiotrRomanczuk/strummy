import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { LabSortSelect } from './LabSortSelect';

type Props = {
  action: string;
  q: string;
  has: string[];
  sort: 'sources' | 'name';
  /** Source id → label, in display order. */
  sources: [string, string][];
};

const CHIP =
  'inline-flex cursor-pointer items-center rounded-md border border-[var(--rule)] bg-[var(--card)] px-2.5 py-1 text-xs text-[var(--ink-3)] transition-colors hover:border-[var(--ink-4)] peer-checked:border-[var(--ink)] peer-checked:bg-[var(--ink)] peer-checked:text-[var(--paper)] peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/40 max-md:min-h-11';

/** GET form: free text, "must appear in" chips (AND) and the sort — all in the URL. */
export async function LabSongFilters({ action, q, has, sort, sources }: Props) {
  const t = await getTranslations('Lab.songs');
  return (
    <form action={action} method="get" role="search" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="lab-songs-q" className="sr-only">
          {t('searchLabel')}
        </label>
        <Input
          id="lab-songs-q"
          name="q"
          defaultValue={q}
          placeholder={t('searchPlaceholder')}
          className="w-full sm:max-w-md sm:flex-1"
        />
        <LabSortSelect defaultValue={sort} />
        <Button type="submit" size="sm">
          {t('apply')}
        </Button>
      </div>
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="sr-only">{t('hasLabel')}</legend>
        <span aria-hidden="true" className="text-sm text-muted-foreground">
          {t('hasLabel')}:
        </span>
        {sources.map(([id, label]) => (
          <span key={id} className="relative">
            <input
              type="checkbox"
              name="has"
              value={id}
              id={`lab-has-${id}`}
              defaultChecked={has.includes(id)}
              className="peer sr-only"
            />
            <label htmlFor={`lab-has-${id}`} className={CHIP}>
              {label}
            </label>
          </span>
        ))}
        {(q || has.length > 0) && (
          <Button asChild variant="ghost" size="sm">
            <Link href={action}>{t('clear')}</Link>
          </Button>
        )}
      </fieldset>
    </form>
  );
}
