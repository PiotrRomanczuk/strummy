'use client';

import { useTranslations } from 'next-intl';

import { SELECT_CLASS } from './assignment-form.constants';
import { Label } from '@/components/ui/label';
import type { AssignmentTemplateRow } from '@/lib/services/assignment-template-queries';

type Props = {
  templates: AssignmentTemplateRow[];
  onApply: (template: AssignmentTemplateRow) => void;
  disabled?: boolean;
};

/** Create-mode "start from template" select — prefills title / brief / checklist. */
export const TemplatePicker = ({ templates, onApply, disabled }: Props) => {
  const t = useTranslations('Assignments');
  if (templates.length === 0) return null;
  return (
    <div className="mb-4 flex flex-col gap-1.5">
      <Label variant="field" htmlFor="assignment-template">
        {t('templatePickerLabel')}
      </Label>
      <select
        id="assignment-template"
        className={SELECT_CLASS}
        defaultValue=""
        disabled={disabled}
        onChange={(e) => {
          const selected = templates.find((x) => x.id === e.target.value);
          if (selected) onApply(selected);
        }}
      >
        <option value="">{t('templatePickerBlankOption')}</option>
        {templates.map((tpl) => (
          <option key={tpl.id} value={tpl.id}>
            {tpl.title}
          </option>
        ))}
      </select>
    </div>
  );
};
