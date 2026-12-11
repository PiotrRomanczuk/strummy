'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = {
  name: string;
  email: string;
  error: string;
  isPending: boolean;
  canSend: boolean;
  onName: (v: string) => void;
  onEmail: (v: string) => void;
  onSend: () => void;
  onCancel: () => void;
};

type FieldProps = {
  id: string;
  label: string;
  type: 'text' | 'email';
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
};

const Field = ({ id, label, type, value, onChange, placeholder }: FieldProps) => (
  <div className="grid min-w-[200px] flex-1 gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      type={type}
      data-testid={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  </div>
);

/** The "Zaproś nauczyciela" form card (design v2 1b). State lives in InviteTeacherButton. */
export const InviteTeacherCard = (p: Props) => {
  const t = useTranslations('Users');
  return (
    <div className="w-full rounded-xl border border-[var(--rule)] bg-[var(--card)] p-5 max-md:p-4">
      <h2 className="m-0 font-[family-name:var(--serif)] text-lg font-normal">
        {t('inviteTeacherCardTitle')}
      </h2>
      <div className="mt-3 flex flex-wrap items-end gap-2.5 max-md:flex-col max-md:items-stretch">
        <Field
          id="invite-teacher-name"
          label={t('inviteTeacherNameLabel')}
          type="text"
          value={p.name}
          onChange={p.onName}
          placeholder={t('inviteTeacherNamePlaceholder')}
        />
        <Field
          id="invite-teacher-email"
          label={t('inviteTeacherEmailLabel')}
          type="email"
          value={p.email}
          onChange={p.onEmail}
          placeholder={t('inviteTeacherEmailPlaceholder')}
        />
        <Button
          type="button"
          data-testid="invite-teacher-send"
          onClick={p.onSend}
          disabled={!p.canSend}
        >
          {p.isPending ? t('sendingLabel') : t('inviteTeacherSendButton')}
        </Button>
        <Button type="button" variant="ghost" onClick={p.onCancel}>
          {t('cancelButton')}
        </Button>
      </div>
      {p.error && (
        <div
          role="alert"
          data-testid="invite-teacher-error"
          className="mt-2 text-xs text-[var(--danger)]"
        >
          {p.error}
        </div>
      )}
    </div>
  );
};
