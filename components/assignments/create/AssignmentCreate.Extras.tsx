'use client';

import { useTranslations } from 'next-intl';

import { exerciseOptions } from '@/components/assignments/checklist/checklist-exercise.helpers';
import { ChecklistEditor } from '@/components/assignments/checklist/ChecklistEditor';
import { ChordDrillEditor } from '@/components/assignments/chord-drill/ChordDrillEditor';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

/**
 * Section V: custom title, checklist, chord drill, templates. Starts folded on
 * create, and open on edit when it already holds something.
 */
export const AssignmentCreateExtras = (props: Props) => {
  const { mode, title, checklist, chordIds, templates, disabled } = props;
  const t = useTranslations('Assignments');

  return (
    <AssignmentCreateSection
      numeral={t('createFormNumeralExtras')}
      title={t('createFormSectionExtrasTitle')}
      isCollapsible
      defaultOpen={mode === 'edit' && Boolean(title || checklist.length || chordIds.length)}
      hasError={props.invalidStepIds.length > 0}
    >
      {mode === 'create' && templates && (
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
      {mode === 'create' && (
        <div className="mt-5 flex items-center gap-2">
          <Checkbox
            id="assignment-save-template"
            checked={props.alsoSaveAsTemplate}
            onCheckedChange={(v) => props.onAlsoSaveAsTemplate(v === true)}
            disabled={disabled}
          />
          <Label htmlFor="assignment-save-template" className="font-normal">
            {t('createFormSaveTemplateCheckbox')}
          </Label>
        </div>
      )}
    </AssignmentCreateSection>
  );
};
