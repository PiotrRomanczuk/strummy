import { getTranslations } from 'next-intl/server';

import { TAB_KINDS, type TabKind } from './lab-tabs.helpers';

/** Songs / exercises / all as a segmented control: radio inputs, so the GET form works without JavaScript. */
export async function LabTabKindSwitch({ kind }: { kind: TabKind }) {
  const t = await getTranslations('Lab.tabs');
  return (
    <fieldset className="inline-flex w-full rounded-lg border bg-muted/40 p-0.5 sm:w-auto">
      <legend className="sr-only">{t('kindLabel')}</legend>
      {TAB_KINDS.map((value) => (
        <label
          key={value}
          className="flex-1 cursor-pointer rounded-md px-3 py-1.5 text-center text-sm text-muted-foreground has-checked:bg-background has-checked:font-medium has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring max-md:min-h-11 max-md:content-center"
        >
          <input
            type="radio"
            name="kind"
            value={value}
            defaultChecked={kind === value}
            className="sr-only"
          />
          {t(`kind.${value}`)}
        </label>
      ))}
    </fieldset>
  );
}
