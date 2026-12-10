'use client';

import { useActionState, useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { updateProfileNameAction, type ProfileSettingsState } from '@/app/actions/profile-settings';
import { Badge } from '@/components/ui/badge';
import { FieldMessage } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { AvatarUpload } from './Settings.AvatarUpload';
import { SettingsCard, SettingsRow } from '../Settings.Card';
import { LanguageField } from './Settings.LanguageField';
import { SettingsSaveFooter, type SaveState } from './Settings.SaveFooter';
import type { SettingsRole } from '../settings.helpers';

const INITIAL: ProfileSettingsState = {};

type Props = {
  userId: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  roles: SettingsRole[];
};

const READONLY = 'bg-[var(--paper)] text-[var(--ink-3)] disabled:opacity-100';

export const ProfileForm = ({ userId, email, fullName, phone, avatarUrl, roles }: Props) => {
  const t = useTranslations('Settings');
  const ids = { name: useId(), phone: useId(), email: useId() };
  // Controlled, so a refused save keeps what was typed (React resets uncontrolled fields after an action).
  const [name, setName] = useState(fullName ?? '');
  const [phoneValue, setPhoneValue] = useState(phone ?? '');
  // `dirty`: edits not saved yet. `touched`: edits since the last answer, which hide a stale error.
  const [dirty, setDirty] = useState(false);
  const [touched, setTouched] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (previous: ProfileSettingsState, formData: FormData) => {
      const result = await updateProfileNameAction(previous, formData);
      setTouched(false);
      if (!result.error) setDirty(false);
      return result;
    },
    INITIAL
  );

  const markEdited = () => {
    setDirty(true);
    setTouched(true);
  };
  const fieldErrors = touched ? undefined : state.fieldErrors;
  const hasFieldErrors = Boolean(fieldErrors && Object.keys(fieldErrors).length > 0);

  let saveState: SaveState = 'clean';
  if (pending) saveState = 'saving';
  else if (state.error && !touched && !hasFieldErrors) saveState = 'error';
  else if (dirty) saveState = 'dirty';
  else if (state.saved) saveState = 'saved';

  return (
    <form action={formAction}>
      <SettingsCard footer={<SettingsSaveFooter state={saveState} error={state.error} />}>
        <SettingsRow label={t('fieldAvatar')}>
          <AvatarUpload
            userId={userId}
            initialUrl={avatarUrl}
            displayName={fullName ?? email}
            urlError={fieldErrors?.avatar_url}
            onChange={markEdited}
          />
        </SettingsRow>
        <SettingsRow label={t('fieldDisplayName')} htmlFor={ids.name} required>
          <Input
            id={ids.name}
            name="full_name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              markEdited();
            }}
            placeholder={t('fieldDisplayNamePlaceholder')}
            maxLength={120}
            required
            aria-invalid={Boolean(fieldErrors?.full_name)}
            aria-describedby={fieldErrors?.full_name ? `${ids.name}-error` : undefined}
          />
          {fieldErrors?.full_name && (
            <FieldMessage id={`${ids.name}-error`} tone="error">
              {fieldErrors.full_name}
            </FieldMessage>
          )}
        </SettingsRow>
        <SettingsRow label={t('fieldPhone')} htmlFor={ids.phone}>
          <Input
            id={ids.phone}
            name="phone"
            type="tel"
            value={phoneValue}
            onChange={(e) => {
              setPhoneValue(e.target.value);
              markEdited();
            }}
            placeholder={t('fieldPhonePlaceholder')}
            maxLength={50}
            aria-invalid={Boolean(fieldErrors?.phone)}
            aria-describedby={fieldErrors?.phone ? `${ids.phone}-error` : undefined}
          />
          {fieldErrors?.phone && (
            <FieldMessage id={`${ids.phone}-error`} tone="error">
              {fieldErrors.phone}
            </FieldMessage>
          )}
        </SettingsRow>
        <SettingsRow label={t('fieldEmail')} htmlFor={ids.email} hint={t('fieldEmailHint')}>
          <Input id={ids.email} value={email} disabled className={READONLY} />
        </SettingsRow>
        <SettingsRow label={t('fieldRole')}>
          <div className="flex flex-wrap gap-2">
            {roles.length === 0 && <Badge variant="outline">{t('rolesNone')}</Badge>}
            {roles.map((role, index) => (
              <Badge
                key={role}
                variant="outline"
                className={cn(
                  index === 0 && 'border-transparent bg-[var(--gold-tint)] text-[var(--gold-2)]'
                )}
              >
                {t(`role.${role}`)}
              </Badge>
            ))}
          </div>
        </SettingsRow>
        <LanguageField />
      </SettingsCard>
    </form>
  );
};
