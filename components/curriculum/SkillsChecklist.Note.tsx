'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

const SMALL_ACTION =
  'mt-1 cursor-pointer border-0 bg-transparent p-0 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--gold-2)] disabled:cursor-not-allowed disabled:opacity-60';

/** The read path — what a student sees. Renders nothing when there is no note. */
export const SkillNoteText = ({ note }: { note: string | null | undefined }) => {
  if (!note) return null;
  return (
    <div
      className="mt-1 text-xs whitespace-pre-wrap text-[var(--ink-3)]"
      data-testid="skill-note-text"
    >
      {note}
    </div>
  );
};

type EditorProps = {
  skillName: string;
  note: string | null | undefined;
  isSaving: boolean;
  onSave: (notes: string) => void;
};

/**
 * The write path (teacher/admin only).
 *
 * Only rendered for a skill that already has a status: `upsertStudentSkill`
 * takes `status` as a required argument, so a note cannot exist without an
 * assessment. That is a fair constraint rather than a limitation to route
 * around — a note about nothing is not an assessment.
 */
export const SkillNoteEditor = ({ skillName, note, isSaving, onSave }: EditorProps) => {
  const t = useTranslations('Users');
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(note ?? '');

  if (!isOpen) {
    return (
      <>
        <SkillNoteText note={note} />
        <button
          type="button"
          // Qualified with the skill name for the same reason the status select
          // is: a level renders 20+ rows, and twenty identical "Add note"
          // buttons tell a screen-reader user nothing about which skill.
          aria-label={`${note ? t('skillNoteEdit') : t('skillNoteAdd')}: ${skillName}`}
          className={SMALL_ACTION}
          disabled={isSaving}
          onClick={() => {
            setDraft(note ?? '');
            setIsOpen(true);
          }}
        >
          {note ? t('skillNoteEdit') : t('skillNoteAdd')}
        </button>
      </>
    );
  }

  return (
    <div className="mt-1.5" data-testid="skill-note-editor">
      <textarea
        aria-label={`${t('skillNoteLabel')}: ${skillName}`}
        value={draft}
        maxLength={1000}
        rows={2}
        disabled={isSaving}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t('skillNotePlaceholder')}
        className="w-full resize-y rounded-md border border-[var(--rule)] bg-[var(--card)] px-2 py-1.5 text-xs text-[var(--ink-2)]"
      />
      <div className="flex gap-3">
        <button
          type="button"
          aria-label={`${t('skillNoteSave')}: ${skillName}`}
          className={SMALL_ACTION}
          disabled={isSaving}
          onClick={() => {
            onSave(draft);
            setIsOpen(false);
          }}
        >
          {t('skillNoteSave')}
        </button>
        <button
          type="button"
          aria-label={`${t('skillNoteCancel')}: ${skillName}`}
          className={`${SMALL_ACTION} !text-[var(--ink-4)]`}
          disabled={isSaving}
          onClick={() => setIsOpen(false)}
        >
          {t('skillNoteCancel')}
        </button>
      </div>
    </div>
  );
};
