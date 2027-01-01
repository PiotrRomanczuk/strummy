'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { formStyles as s } from '@/components/shared/form.styles';
import { ChecklistEditor } from '@/components/assignments/checklist/ChecklistEditor';
import {
  createAssignmentTemplate,
  deleteAssignmentTemplate,
  updateAssignmentTemplate,
} from '@/app/actions/assignment-templates';
import type { SongOption } from '@/lib/services/lesson-form-data';
import { blankStepIds, sanitizeChecklist, type ChecklistItem } from '@/schemas/AssignmentSchema';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

type Props = {
  mode: 'create' | 'edit';
  teacherId: string;
  initial?: { id: string; title: string; description: string | null; checklist: ChecklistItem[] };
  /** Exercises a checklist step can link to. */
  exercises?: SongOption[];
};

// eslint-disable-next-line max-lines-per-function -- template form (inline styles)
export const TemplateEdit = ({ mode, teacherId, initial, exercises }: Props) => {
  const router = useRouter();
  const t = useTranslations('Assignments');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(initial?.checklist ?? []);
  const [error, setError] = useState('');
  const [invalidIds, setInvalidIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (!title.trim()) {
      setError(t('templateEditTitleRequiredError'));
      return;
    }
    // Sanitizing drops blank steps, and an exercise link with them: ask first.
    const blank = blankStepIds(checklist);
    setInvalidIds(blank);
    if (blank.length > 0) {
      formRef.current?.querySelector<HTMLInputElement>(`[id="step-${blank[0]}"]`)?.focus();
      return;
    }
    setIsSaving(true);
    setError('');
    const fields = {
      title: title.trim(),
      description: description.trim() || null,
      checklist: sanitizeChecklist(checklist),
    };
    // A rejected call (network, 500) resolves to null instead of leaving the form locked.
    const result = await (
      mode === 'edit' && initial
        ? updateAssignmentTemplate({ id: initial.id, ...fields })
        : createAssignmentTemplate({ ...fields, teacher_id: teacherId })
    ).catch(() => null);
    if (!result || 'error' in result) {
      setError(
        result ? t(`templateActionErrors.${result.error}`) : t('templateEditSaveFailedFallback')
      );
      setIsSaving(false);
      return;
    }
    router.push('/dashboard/assignments/templates');
    router.refresh();
  };

  const handleDelete = async () => {
    if (!initial) return;
    setIsSaving(true);
    setError('');
    const result = await deleteAssignmentTemplate(initial.id).catch(() => null);
    if (!result || 'error' in result) {
      setError(
        result ? t(`templateActionErrors.${result.error}`) : t('templateEditDeleteFailedFallback')
      );
      setIsSaving(false);
      return;
    }
    router.push('/dashboard/assignments/templates');
    router.refresh();
  };

  return (
    <div style={s.page}>
      <form ref={formRef} style={s.shell} onSubmit={handleSubmit}>
        <div style={s.eyebrow}>
          {mode === 'edit' ? t('templateEditEyebrowEdit') : t('templateEditEyebrowNew')}
        </div>
        <h1 style={s.title}>
          {mode === 'edit' ? t('templateEditEyebrowEdit') : t('templateEditEyebrowNew')}
        </h1>

        {error && <div style={s.error}>{error}</div>}

        <div style={s.field}>
          <label style={s.label} htmlFor="template-title">
            {t('createFormTitleLabel')}
          </label>
          <input
            id="template-title"
            style={s.input}
            value={title}
            placeholder={t('templateEditTitlePlaceholder')}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div style={s.field}>
          <label style={s.label} htmlFor="template-brief">
            {t('createFormBriefLabel')}
          </label>
          <textarea
            id="template-brief"
            style={s.textarea}
            value={description}
            placeholder={t('templateEditBriefPlaceholder')}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <ChecklistEditor
          items={checklist}
          onChange={(items) => {
            setChecklist(items);
            setInvalidIds([]);
          }}
          invalidIds={invalidIds}
          disabled={isSaving}
          exercises={exercises}
        />

        <div style={s.actions}>
          <button type="submit" style={s.primary} disabled={isSaving} className="max-md:min-h-11">
            {isSaving
              ? t('createFormSavingButton')
              : mode === 'edit'
                ? t('createFormSaveChangesButton')
                : t('templateEditCreateButton')}
          </button>
          <Link href="/dashboard/assignments/templates" style={s.cancel} className="ui-tap">
            {t('createFormCancelLink')}
          </Link>
          {mode === 'edit' && initial && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  disabled={isSaving}
                  style={{
                    ...s.cancel,
                    marginLeft: 'auto',
                    color: 'var(--danger)',
                    cursor: 'pointer',
                    background: 'none',
                    border: 'none',
                  }}
                >
                  {t('templateEditDeleteButton')}
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('templateEditDeleteDialogTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t('templateEditDeleteDialogDescription')}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('templateEditKeepButton')}</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>
                    {t('templateEditDeleteButton')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </form>
    </div>
  );
};
