'use client';

import type { ChangeEvent } from 'react';
import { useTranslations } from 'next-intl';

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

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value as SkillStatus;
    if (SKILL_STATUSES.includes(value)) onUpdate(skillId, value);
  };

  return (
    <select
      aria-label={`${t('detailTabSkills')}: ${skillName}`}
      value={status ?? ''}
      onChange={handleChange}
      disabled={isUpdating}
      className={`${STATUS_SLOT} rounded-md border border-[var(--rule)] bg-[var(--card)] px-1.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] ${
        STATUS_TEXT_CLASS[status ?? 'developing']
      } ${isUpdating ? 'cursor-wait' : 'cursor-pointer'}`}
    >
      <option value="" disabled>
        {t('skillStatusNotStarted')}
      </option>
      {SKILL_STATUSES.map((s) => (
        <option key={s} value={s}>
          {t(statusLabelKey(s))}
        </option>
      ))}
    </select>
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
  onSaveNote?: (skillId: string, notes: string) => void;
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
  onSaveNote?: (skillId: string, notes: string) => void;
}) => {
  const t = useTranslations('Users');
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
        {row.skill.category}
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
