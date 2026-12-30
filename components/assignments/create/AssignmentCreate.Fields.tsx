'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { AssignmentCreateSection as Section } from './AssignmentCreate.Section';
import { DESCRIPTION_MAX, SELECT_CLASS } from './assignment-form.constants';
import { Input } from '@/components/ui/input';
import { Label, FieldMessage } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { StudentPillPicker } from '@/components/shared/student-pill-picker';
import { SongSelect } from '@/components/songs/song-picker';
import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';
import { cn } from '@/lib/utils';
import { DAILY_TARGET_OPTIONS } from '@/schemas/AssignmentSchema';

/** Radix Select cannot hold an empty value, so "no daily target" gets a token. */
const NO_TARGET = 'none';

type Props = {
  mode: 'create' | 'edit';
  students: StudentOption[];
  songs: SongOption[];
  studentIds: string[];
  dueDate: string;
  songId: string;
  description: string;
  dailyTargetMinutes: number | null;
  fieldErrors: { student?: string; title?: string };
  /** Rendered under the description (the AI generator and its proposal). */
  descriptionExtra?: ReactNode;
  onToggleStudent: (id: string) => void;
  onDueDate: (v: string) => void;
  onSongId: (v: string) => void;
  onDescription: (v: string) => void;
  onDailyTargetMinutes: (v: number | null) => void;
};

/** Sections I–III of the design v2 assignment form: who · what · when. */
export const AssignmentCreateFields = (props: Props) => {
  const { mode, students, songs, studentIds, songId, description, fieldErrors } = props;
  const t = useTranslations('Assignments');
  const selectedSong = songs.find((song) => song.id === songId);

  return (
    <>
      {mode === 'create' && (
        <Section numeral={t('createFormNumeralWho')} title={t('createFormSectionStudentsTitle')}>
          <div id="assignment-student" tabIndex={-1} className="outline-none">
            <StudentPillPicker
              students={students}
              selectedIds={studentIds}
              onToggle={props.onToggleStudent}
              label={t('createFormStudentLabel')}
              searchPlaceholder={t('createFormFindStudent')}
            />
          </div>
          <FieldMessage tone={fieldErrors.student ? 'error' : 'hint'} role="status">
            {fieldErrors.student ?? t('createFormSelectedCount', { count: studentIds.length })}
          </FieldMessage>
        </Section>
      )}

      <Section numeral={t('createFormNumeralWhat')} title={t('createFormSectionSongTitle')}>
        <div className="flex flex-col gap-1.5">
          <Label variant="field" htmlFor="assignment-song">
            {t('createFormSongDrillLabel')}
          </Label>
          <SongSelect
            id="assignment-song"
            songs={songs}
            value={songId}
            onChange={props.onSongId}
            className={cn(
              SELECT_CLASS,
              'flex cursor-pointer items-center justify-between gap-2 text-left',
              !songId && 'text-muted-foreground',
              fieldErrors.title && 'border-destructive'
            )}
          >
            <span className="truncate">
              {selectedSong
                ? `${selectedSong.title}${selectedSong.author ? ` — ${selectedSong.author}` : ''}`
                : t('createFormNoSongOption')}
            </span>
            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
          </SongSelect>
        </div>
        <div className="mt-4 flex flex-col gap-1.5">
          <Label variant="field" htmlFor="assignment-notes">
            {t('createFormTaskLabel')}
          </Label>
          <Textarea
            id="assignment-notes"
            className="min-h-24"
            maxLength={DESCRIPTION_MAX}
            value={description}
            placeholder={t('createFormBriefPlaceholder')}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby="assignment-notes-hint"
            onChange={(e) => props.onDescription(e.target.value)}
          />
          <div className="flex justify-between gap-3" id="assignment-notes-hint">
            <FieldMessage tone={fieldErrors.title ? 'error' : 'hint'} className="mt-0" role="alert">
              {fieldErrors.title ?? t('createFormSongOrTaskHint')}
            </FieldMessage>
            <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
              {description.length} / {DESCRIPTION_MAX}
            </span>
          </div>
          {props.descriptionExtra}
        </div>
      </Section>

      <Section
        numeral={t('createFormNumeralWhen')}
        title={t(
          SHOW_ASSIGNMENT_EXTRAS ? 'createFormSectionDueTitle' : 'createFormSectionDueTitleCore'
        )}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label variant="field" htmlFor="assignment-due">
              {t('createFormDueDateLabel')}
            </Label>
            <Input
              id="assignment-due"
              type="date"
              value={props.dueDate}
              onChange={(e) => props.onDueDate(e.target.value)}
            />
          </div>
          {SHOW_ASSIGNMENT_EXTRAS && (
            <div className="flex flex-col gap-1.5">
              <Label variant="field" htmlFor="assignment-daily-target">
                {t('createFormDailyTargetLabel')}
              </Label>
              <Select
                value={props.dailyTargetMinutes ? String(props.dailyTargetMinutes) : NO_TARGET}
                onValueChange={(v) =>
                  props.onDailyTargetMinutes(v === NO_TARGET ? null : Number(v))
                }
              >
                <SelectTrigger id="assignment-daily-target" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TARGET}>{t('createFormNoTargetOption')}</SelectItem>
                  {DAILY_TARGET_OPTIONS.map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      {t('createFormMinPerDay', { minutes: m })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </Section>
    </>
  );
};
