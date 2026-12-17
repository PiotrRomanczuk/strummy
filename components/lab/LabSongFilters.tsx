import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
  'cursor-pointer gap-1.5 rounded-md border border-[var(--rule)] bg-[var(--card)] px-2.5 py-1 text-xs font-normal text-[var(--ink-3)] transition-colors hover:border-[var(--ink-4)] has-[[data-state=checked]]:border-[var(--ink)] max-md:min-h-11';

/** GET form: free text, "must appear in" chips (AND) and the sort — all in the URL. */
export async function LabSongFilters({ action, q, has, sort, sources }: Props) {
  const t = await getTranslations('Lab.songs');
  return (
    <form action={action} method="get" role="search" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="lab-songs-q" className="sr-only">
          {t('searchLabel')}
        </Label>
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
          <Label key={id} htmlFor={`lab-has-${id}`} className={CHIP}>
            <Checkbox
              name="has"
              value={id}
              id={`lab-has-${id}`}
              defaultChecked={has.includes(id)}
            />
            {label}
          </Label>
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
