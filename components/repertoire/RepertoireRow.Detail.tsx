'use client';

import { useState } from 'react';

import type { StudentRepertoireWithSong } from '@/types/StudentRepertoire';

import { RepertoireRowEditor } from './RepertoireRow.Editor';
import { useRepertoireSave } from './useRepertoireSave';

type Props = {
  entry: StudentRepertoireWithSong;
  onSaved: () => void;
};

/** Owns the draft notes + difficulty and the save call; mounted only while open. */
export const RepertoireRowDetail = ({ entry, onSaved }: Props) => {
  const [notes, setNotes] = useState(entry.student_notes ?? '');
  const [difficulty, setDifficulty] = useState<number | ''>(entry.difficulty_rating ?? '');
  const { save, hasError, isPending } = useRepertoireSave(entry.id, onSaved);

  return (
    <RepertoireRowEditor
      entryId={entry.id}
      notes={notes}
      onNotesChange={setNotes}
      difficulty={difficulty}
      onDifficultyChange={setDifficulty}
      onSave={() => save(notes, difficulty)}
      isPending={isPending}
      hasError={hasError}
    />
  );
};
