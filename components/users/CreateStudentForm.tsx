'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { CreateStudentFormFields } from './CreateStudentForm.Fields';
import { CreateStudentFormHeader } from './student-form/CreateStudentForm.Header';
import { CreateStudentFormInviteFailed } from './CreateStudentForm.InviteFailed';
import { CreateStudentFormPreview } from './CreateStudentForm.Preview';
import { useCreateStudentForm } from './useCreateStudentForm';

const FORM_ID = 'create-student-form';

/**
 * "Dodaj ucznia" (design v2, 2a–2c): section cards on the left, a sticky live
 * preview on the right from `lg` up (hidden on phones), submit pinned to the
 * bottom on phones.
 */
export const CreateStudentForm = () => {
  const { values, errors, error, isPending, setField, handleSubmit, previewName, inviteFailedFor } =
    useCreateStudentForm();

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pb-40 pt-6 text-[13px] leading-snug text-[var(--ink)] md:px-10 md:pb-24 md:pt-7">
      <CreateStudentFormHeader formId={FORM_ID} isPending={isPending} />

      {/* noValidate: the checks (and their Polish messages) are ours, not the browser's. */}
      <form
        id={FORM_ID}
        noValidate
        onSubmit={handleSubmit}
        className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div className="flex min-w-0 flex-col gap-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription className="text-destructive">{error}</AlertDescription>
            </Alert>
          )}
          <CreateStudentFormFields values={values} onChange={setField} errors={errors} />
          {inviteFailedFor && <CreateStudentFormInviteFailed studentId={inviteFailedFor} />}
        </div>

        <aside className="hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-5 lg:sticky lg:top-4 lg:block">
          <CreateStudentFormPreview
            name={previewName}
            instrument={values.instrument}
            skillLevel={values.skillLevel}
            avatarColor={values.avatarColor}
            lessonDay={values.lessonDay}
            lessonTime={values.lessonTime}
            lessonDuration={values.lessonDuration}
            lessonRate={values.lessonRate}
          />
        </aside>
      </form>
    </div>
  );
};
