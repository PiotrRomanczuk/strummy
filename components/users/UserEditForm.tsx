'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { StudentFieldsBilling } from './StudentFields.Billing';
import { StudentFieldsContact } from './StudentFields.Contact';
import { StudentFieldsIdentity } from './StudentFields.Identity';
import { StudentFieldsSchedule } from './StudentFields.Schedule';
import { StudentFormCard } from './student-form/StudentFormCard';
import { StudentField } from './student-fields.shared';
import { invalidInputClass, requiredInputClass } from './student-form/student-fields.styles';
import { UserEditFormAccount } from './UserEditForm.Account';
import { UserEditFormHeader } from './UserEditForm.Header';
import { useUserEditForm } from './useUserEditForm';
import type { EditableUser, StudentStatus } from './user-edit-form.types';

export type { EditableUser, StudentStatus };

const FORM_ID = 'user-edit-form';

type Props = {
  user: EditableUser;
  /** Admin only: role flags, the account-active toggle and the rate. A teacher edits the card and archives. */
  canManageAccount?: boolean;
};

/**
 * "Edytuj użytkownika" (design v2, 3a): the same section cards as "Dodaj
 * ucznia", plus the "Dostęp" card. Someone without the student role gets only
 * "Nazwa wyświetlana" and "Dostęp".
 */
export const UserEditForm = ({ user, canManageAccount = true }: Props) => {
  const t = useTranslations('Users');
  const form = useUserEditForm(user, canManageAccount);
  const { values, setField, errors, isStudent } = form;
  const name = user.fullName ?? user.email ?? t('editFormProfileFallback');

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pb-40 pt-6 text-[13px] leading-snug text-[var(--ink)] md:px-10 md:pb-24 md:pt-7">
      <div className="mx-auto max-w-[780px]">
        <UserEditFormHeader
          userId={user.id}
          name={name}
          formId={FORM_ID}
          isSaving={form.isSaving}
          isSaved={form.saved && !form.error}
        />
        {/* noValidate: the checks (and their Polish messages) are ours, not the browser's. */}
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void form.save();
          }}
          className="flex flex-col gap-4"
        >
          {form.error && (
            <Alert variant="destructive">
              <AlertDescription className="text-destructive">{form.error}</AlertDescription>
            </Alert>
          )}
          {isStudent ? (
            <>
              <StudentFieldsIdentity values={values} onChange={setField} errors={errors} />
              <StudentFieldsContact
                values={values}
                onChange={setField}
                errors={errors}
                showStudentEmail={false}
              />
              <StudentFieldsSchedule values={values} onChange={setField} errors={errors} />
              <StudentFieldsBilling
                values={values}
                onChange={setField}
                errors={errors}
                canSetRate={canManageAccount}
              />
            </>
          ) : (
            <StudentFormCard
              title={t('editFormDisplayNameTitle')}
              populated={values.fullName.trim() ? 1 : 0}
              total={1}
              testId="user-edit-card-name"
            >
              <StudentField label={t('editFormFullNameLabel')} required error={errors.fullName}>
                <input
                  value={values.fullName}
                  onChange={(e) => setField('fullName', e.target.value)}
                  maxLength={200}
                  aria-invalid={Boolean(errors.fullName)}
                  className={cn(requiredInputClass, errors.fullName && invalidInputClass)}
                />
              </StudentField>
            </StudentFormCard>
          )}

          <UserEditFormAccount
            name={name}
            canManageAccount={canManageAccount}
            isAdmin={form.isAdmin}
            isTeacher={form.isTeacher}
            isStudent={form.isStudent}
            isActive={form.isActive}
            studentStatus={form.studentStatus}
            onIsAdmin={form.setIsAdmin}
            onIsTeacher={form.setIsTeacher}
            onIsStudent={form.setIsStudent}
            onIsActive={form.setIsActive}
            onStudentStatus={form.setStudentStatus}
          />
        </form>
      </div>
    </div>
  );
};
