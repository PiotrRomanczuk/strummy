'use client';

import { useTranslations } from 'next-intl';

import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
      <Select
        disabled={disabled}
        onValueChange={(id) => {
          const selected = templates.find((x) => x.id === id);
          if (selected) onApply(selected);
        }}
      >
        <SelectTrigger id="assignment-template" className="w-full">
          <SelectValue placeholder={t('templatePickerBlankOption')} />
        </SelectTrigger>
        <SelectContent>
          {templates.map((tpl) => (
            <SelectItem key={tpl.id} value={tpl.id}>
              {tpl.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
