'use client';

import { ProfileForm } from './profile/Settings.ProfileForm';
import { SettingsDangerZone } from './Settings.DangerZone';
import type { SettingsRole } from './settings.helpers';

type Props = {
  userId: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  roles: SettingsRole[];
  deletionScheduledFor: string | null;
};

/** Settings · Profile tab: the profile form and the danger zone. */
export const Settings = ({
  userId,
  email,
  fullName,
  phone,
  avatarUrl,
  roles,
  deletionScheduledFor,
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
      <SettingsDangerZone deletionScheduledFor={deletionScheduledFor} />
    </div>
  );
};
