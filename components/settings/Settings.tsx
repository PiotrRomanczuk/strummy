'use client';

import { ProfileForm } from './profile/Settings.ProfileForm';
import { SettingsDangerZone } from './Settings.DangerZone';
import { SettingsDataExport } from './Settings.DataExport';
import type { SettingsRole } from './settings.helpers';

type Props = {
  userId: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  roles: SettingsRole[];
  deletionScheduledFor: string | null;
  /** Profile id of a student, who can download their own data; null for anyone else. */
  exportStudentId: string | null;
};

/** Settings · Profile tab: the profile form, a student's data export and the danger zone. */
export const Settings = ({
  userId,
  email,
  fullName,
  phone,
  avatarUrl,
  roles,
  deletionScheduledFor,
  exportStudentId,
}: Props) => {
  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <ProfileForm
        userId={userId}
        email={email}
        fullName={fullName}
        phone={phone}
        avatarUrl={avatarUrl}
        roles={roles}
      />
      {exportStudentId && <SettingsDataExport studentId={exportStudentId} />}
      <SettingsDangerZone deletionScheduledFor={deletionScheduledFor} />
    </div>
  );
};
