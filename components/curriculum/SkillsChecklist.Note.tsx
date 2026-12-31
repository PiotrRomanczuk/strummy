'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

const SMALL_ACTION = 'mt-1 h-auto p-0 max-md:min-h-0 max-md:min-w-0';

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
  /** Resolves to false when the note was not stored: the draft then stays open. */
  onSave: (notes: string) => Promise<boolean>;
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
        <Button
          type="button"
          variant="link"
          size="sm"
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
        </Button>
      </>
    );
  }

  return (
    <div className="mt-1.5" data-testid="skill-note-editor">
      <Textarea
        aria-label={`${t('skillNoteLabel')}: ${skillName}`}
        value={draft}
        maxLength={1000}
        rows={2}
        disabled={isSaving}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t('skillNotePlaceholder')}
        className="min-h-0 resize-y"
      />
      <div className="flex gap-3">
        <Button
          type="button"
          variant="link"
          size="sm"
          aria-label={`${t('skillNoteSave')}: ${skillName}`}
          className={SMALL_ACTION}
          disabled={isSaving}
          onClick={async () => {
            if (await onSave(draft)) setIsOpen(false);
          }}
        >
          {t('skillNoteSave')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`${t('skillNoteCancel')}: ${skillName}`}
          className={SMALL_ACTION}
          disabled={isSaving}
          onClick={() => setIsOpen(false)}
        >
          {t('skillNoteCancel')}
        </Button>
      </div>
    </div>
  );
};
