'use client';

import { useTranslations } from 'next-intl';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToneBadge } from '@/components/shared/ToneBadge';
import type { Skill, StudentSkill } from '@/app/actions/student-skills';
import { SKILL_STATUSES, type SkillStatus } from '@/types/StudentSkills';
import { SkillNoteEditor, SkillNoteText } from './SkillsChecklist.Note';
import { skillStatusTone } from './skills-checklist.helpers';

/**
 * Row layout, mobile first. Phone: name on top, category and status under it,
 * note last. From `sm`: name / category / note stacked on the left, status
 * centred on the right — no fixed 160 px column.
 */
const ROW_CLASS = 'grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 sm:px-5';
const STATUS_SLOT = 'col-start-2 row-start-2 justify-self-end sm:row-span-3 sm:row-start-1';

const STATUS_TEXT_CLASS: Record<SkillStatus, string> = {
  developing: 'text-[var(--ink-3)]',
  progressing: 'text-[var(--info)]',
  proficient: 'text-[var(--gold-2)]',
  mastered: 'text-[var(--success)]',
};

export const statusLabelKey = (status: SkillStatus | null): string =>
  status ? `skillStatus${status[0].toUpperCase()}${status.slice(1)}` : 'skillStatusNotStarted';

export type Row = { skill: Skill; studentSkill: StudentSkill | undefined };

const StatusSelect = ({
  skillId,
  skillName,
  status,
  isUpdating,
  onUpdate,
}: {
  skillId: string;
  skillName: string;
  status: SkillStatus | null;
  isUpdating: boolean;
  onUpdate: (skillId: string, status: SkillStatus) => void;
}) => {
  const t = useTranslations('Users');

  const handleChange = (value: string) => {
    const next = value as SkillStatus;
    if (SKILL_STATUSES.includes(next)) onUpdate(skillId, next);
  };

  return (
    <Select value={status ?? ''} onValueChange={handleChange} disabled={isUpdating}>
      <SelectTrigger
        size="sm"
        aria-label={`${t('detailTabSkills')}: ${skillName}`}
        className={`${STATUS_SLOT} ${STATUS_TEXT_CLASS[status ?? 'developing']}`}
      >
        <SelectValue placeholder={t('skillStatusNotStarted')} />
      </SelectTrigger>
      <SelectContent>
        {SKILL_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {t(statusLabelKey(s))}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const RowNote = ({
  row,
  canNote,
  isUpdating,
  onSaveNote,
}: {
  row: Row;
  canNote: boolean;
  isUpdating: boolean;
  onSaveNote?: (skillId: string, notes: string) => Promise<boolean>;
}) =>
  canNote ? (
    <SkillNoteEditor
      skillName={row.skill.name}
      note={row.studentSkill?.notes}
      isSaving={isUpdating}
      onSave={(notes) => onSaveNote!(row.skill.id, notes)}
    />
  ) : (
    <SkillNoteText note={row.studentSkill?.notes} />
  );

export const SkillRow = ({
  row,
  canEdit,
  isUpdating,
  onUpdate,
  onSaveNote,
}: {
  row: Row;
  canEdit: boolean;
  isUpdating: boolean;
  onUpdate: (skillId: string, status: SkillStatus) => void;
  onSaveNote?: (skillId: string, notes: string) => Promise<boolean>;
}) => {
  const t = useTranslations('Users');
  // A category added to the catalogue later shows as written until it gets a translation.
  const categoryKey = `skillCategories.${row.skill.category}`;
  const categoryLabel = t.has(categoryKey) ? t(categoryKey) : row.skill.category;
  const status = (row.studentSkill?.status as SkillStatus | undefined) ?? null;
  // The note editor needs a status to attach to — `upsertStudentSkill` requires
  // one. An unassessed skill therefore gets no note affordance.
  const canNote = canEdit && Boolean(onSaveNote) && status !== null;

  return (
    <div className={ROW_CLASS} data-testid="skill-row">
      <div className="col-span-2 min-w-0 font-[family-name:var(--serif)] text-[15px] italic text-[var(--ink)] sm:col-span-1">
        {row.skill.name}
      </div>
      <div className="font-mono text-[11px] text-[var(--ink-4)] sm:row-start-2">
        {categoryLabel}
      </div>

      {canEdit ? (
        <StatusSelect
          skillId={row.skill.id}
          skillName={row.skill.name}
          status={status}
          isUpdating={isUpdating}
          onUpdate={onUpdate}
        />
      ) : (
        <span className={STATUS_SLOT}>
          <ToneBadge tone={skillStatusTone(status)} status={status ?? 'none'}>
            {t(statusLabelKey(status))}
          </ToneBadge>
        </span>
      )}

      <div className="col-span-2 min-w-0 empty:hidden sm:col-span-1">
        <RowNote row={row} canNote={canNote} isUpdating={isUpdating} onSaveNote={onSaveNote} />
      </div>
    </div>
  );
};
