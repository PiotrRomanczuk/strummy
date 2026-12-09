'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import { StudentField } from './student-fields.shared';
import { inputClass } from './student-fields.styles';
import type { StudentStatus } from './user-edit-form.types';

type RoleCheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
};

const RoleCheckbox = ({ label, checked, onChange }: RoleCheckboxProps) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-0">
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="size-4 accent-[var(--ink)]"
    />
    {label}
  </label>
);

type Props = {
  /** Shown in the deactivation dialog. */
  name: string;
  /** False for a teacher: only the student status (archive) is shown. */
  canManageAccount?: boolean;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isActive: boolean;
  studentStatus: StudentStatus;
  onIsAdmin: (v: boolean) => void;
  onIsTeacher: (v: boolean) => void;
  onIsStudent: (v: boolean) => void;
  onIsActive: (v: boolean) => void;
  onStudentStatus: (v: StudentStatus) => void;
};

/** "Dostęp" card (design v2, 3a): roles, student status and the account-active switch. */
export const UserEditFormAccount = ({
  name,
  canManageAccount = true,
  isAdmin,
  isTeacher,
  isStudent,
  isActive,
  studentStatus,
  onIsAdmin,
  onIsTeacher,
  onIsStudent,
  onIsActive,
  onStudentStatus,
}: Props) => {
  const t = useTranslations('Users');
  const tRoles = useTranslations('Roles');
  const [showDeactivateDialog, setShowDeactivateDialog] = useState(false);

  // A teacher editing a non-student has nothing to change here.
  if (!canManageAccount && !isStudent) return null;

  return (
    <section
      data-testid="user-edit-card-access"
      className="rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-4 md:px-[22px] md:py-5"
    >
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="m-0 font-[family-name:var(--serif)] text-lg font-medium tracking-[-0.01em] text-[var(--ink)]">
          {t('accountSectionTitle')}
        </h2>
        <span className="shrink-0 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
          {t('accountSectionHint')}
        </span>
      </div>
      <div className="flex flex-col gap-4">
        {canManageAccount && (
          <StudentField label={t('accountRolesLabel')} hint={t('accountRolesHint')}>
            <div className="flex flex-wrap gap-x-6 gap-y-1">
              <RoleCheckbox label={tRoles('admin')} checked={isAdmin} onChange={onIsAdmin} />
              <RoleCheckbox label={tRoles('teacher')} checked={isTeacher} onChange={onIsTeacher} />
              <RoleCheckbox label={tRoles('student')} checked={isStudent} onChange={onIsStudent} />
            </div>
          </StudentField>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {isStudent && (
            <StudentField label={t('accountStudentStatusLabel')}>
              <select
                value={studentStatus}
                onChange={(e) => onStudentStatus(e.target.value as StudentStatus)}
                className={inputClass}
              >
                <option value="active">{t('filterActiveOption')}</option>
                <option value="archived">{t('filterArchivedOption')}</option>
              </select>
            </StudentField>
          )}
          {canManageAccount && (
            <StudentField label={t('accountLabel')}>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm md:min-h-[38px]">
                <Switch
                  checked={isActive}
                  onCheckedChange={(v) => (v ? onIsActive(true) : setShowDeactivateDialog(true))}
                />
                {t('accountActiveToggleLabel')}
              </label>
            </StudentField>
          )}
        </div>
      </div>

      <AlertDialog open={showDeactivateDialog} onOpenChange={setShowDeactivateDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('accountDeactivateDialogTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('accountDeactivateDialogDescription', { name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancelButton')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onIsActive(false);
                setShowDeactivateDialog(false);
              }}
            >
              {t('accountDeactivateConfirmButton')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};
