'use client';

import { useTranslations } from 'next-intl';

import { exerciseOptions } from '@/components/assignments/checklist/checklist-exercise.helpers';
import { ChecklistEditor } from '@/components/assignments/checklist/ChecklistEditor';
import { ChordDrillEditor } from '@/components/assignments/chord-drill/ChordDrillEditor';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import type { AssignmentTemplateRow } from '@/lib/services/assignment-template-queries';
import type { SongOption } from '@/lib/services/lesson-form-data';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';

import { TITLE_MAX } from './assignment-form.constants';
import { AssignmentCreateSection } from './AssignmentCreate.Section';
import { TemplatePicker } from './TemplatePicker';

type Props = {
  mode: 'create' | 'edit';
  title: string;
  titlePlaceholder: string;
  checklist: ChecklistItem[];
  /** Ids of steps left empty after a failed submit. */
  invalidStepIds: string[];
  chordIds: string[];
  templates?: AssignmentTemplateRow[];
  /** The song library; checklist steps link to its exercises. */
  songs: SongOption[];
  alsoSaveAsTemplate: boolean;
  disabled: boolean;
  onTitle: (v: string) => void;
  onChecklist: (v: ChecklistItem[]) => void;
  onChordIds: (v: string[]) => void;
  onApplyTemplate: (t: AssignmentTemplateRow) => void;
  onAlsoSaveAsTemplate: (v: boolean) => void;
};

const SaveAsTemplateCheckbox = (props: {
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) => {
  const t = useTranslations('Assignments');
  return (
    <div className="mt-5 flex items-center gap-2">
      <Checkbox
        id="assignment-save-template"
        checked={props.checked}
        onCheckedChange={(v) => props.onChange(v === true)}
        disabled={props.disabled}
      />
      <Label htmlFor="assignment-save-template" className="font-normal">
        {t('createFormSaveTemplateCheckbox')}
      </Label>
    </div>
  );
};

/**
 * The last section: custom title, checklist, chord drill, templates. Starts folded on
 * create, and open on edit when it already holds something.
 */
export const AssignmentCreateExtras = (props: Props) => {
  const { mode, title, checklist, chordIds, templates, disabled } = props;
  const t = useTranslations('Assignments');
  const hasTemplates = SHOW_ASSIGNMENT_EXTRAS && mode === 'create';

  return (
    <AssignmentCreateSection
      numeral={t(
        SHOW_ASSIGNMENT_EXTRAS ? 'createFormNumeralExtras' : 'createFormNumeralExtrasCore'
      )}
      title={t('createFormSectionExtrasTitle')}
      isCollapsible
      defaultOpen={mode === 'edit' && Boolean(title || checklist.length || chordIds.length)}
      hasError={props.invalidStepIds.length > 0}
    >
      {hasTemplates && templates && (
        <TemplatePicker templates={templates} disabled={disabled} onApply={props.onApplyTemplate} />
      )}
      <div className="flex flex-col gap-1.5">
        <Label variant="field" htmlFor="assignment-title">
          {t('createFormTitleLabel')}
        </Label>
        <Input
          id="assignment-title"
          maxLength={TITLE_MAX}
          value={title}
          placeholder={props.titlePlaceholder}
          onChange={(e) => props.onTitle(e.target.value)}
        />
      </div>
      <ChecklistEditor
        items={checklist}
        onChange={props.onChecklist}
        disabled={disabled}
        invalidIds={props.invalidStepIds}
        exercises={exerciseOptions(props.songs)}
      />
      <ChordDrillEditor selected={chordIds} onChange={props.onChordIds} disabled={disabled} />
      {hasTemplates && (
        <SaveAsTemplateCheckbox
          checked={props.alsoSaveAsTemplate}
          disabled={disabled}
          onChange={props.onAlsoSaveAsTemplate}
        />
      )}
    </AssignmentCreateSection>
  );
};
