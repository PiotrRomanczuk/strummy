import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { LabTabKindSwitch } from './LabTabFilters.Kind';
import { LabTabFilterSelect } from './LabTabFilters.Select';
import { tabRole, type TabKind } from './lab-tabs.helpers';

type Choice = { name: string; value: string; options: string[] };

type Props = {
  action: string;
  q: string;
  kind: TabKind;
  choices: Choice[];
};

const ROW = 'flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center';

/** GET form over the tab library: text, songs vs exercises, tuning, instrument, exercise topic. */
export async function LabTabFilters({ action, q, kind, choices }: Props) {
  const t = await getTranslations('Lab.tabs');
  const isFiltered = q || kind !== 'all' || choices.some((choice) => choice.value);
  const label = (name: string, option: string) =>
    name === 'role' ? t(`role.${tabRole(option)}`) : option;
  return (
    <form action={action} method="get" role="search" className="space-y-3">
      <div className={ROW}>
        <label htmlFor="lab-tabs-q" className="sr-only">
          {t('searchLabel')}
        </label>
        <Input
          id="lab-tabs-q"
          name="q"
          defaultValue={q}
          placeholder={t('searchPlaceholder')}
          className="sm:max-w-xs"
        />
        <LabTabKindSwitch kind={kind} />
      </div>
      <div className={ROW}>
        {choices.map((choice) => (
          <LabTabFilterSelect
            key={choice.name}
            name={choice.name}
            anyLabel={t(`filter.${choice.name}`)}
            value={choice.value}
            options={choice.options.map((value) => ({ value, label: label(choice.name, value) }))}
          />
        ))}
        <Button type="submit" variant="secondary" className="max-md:w-full">
          {t('apply')}
        </Button>
        {isFiltered && (
          <Button asChild variant="ghost" size="sm" className="max-md:min-h-11">
            <Link href={action}>{t('clear')}</Link>
          </Button>
        )}
      </div>
    </form>
  );
}
