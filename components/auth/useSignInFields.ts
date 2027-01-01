'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { SignInSchema } from '@/schemas/AuthSchema';
import { translateAuthMessage } from '@/components/auth/auth-messages.helpers';

type Field = 'email' | 'password';

/**
 * E-mail + password values and their validation message per field. A message
 * shows only once the field was left (blur) or the form submitted (design 1c).
 */
export function useSignInFields(onEdit: () => void) {
  const t = useTranslations('Auth');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<Record<Field, boolean>>({ email: false, password: false });

  const errors = useMemo(() => {
    const found: Partial<Record<Field, string>> = {};
    const result = SignInSchema.safeParse({ email, password });
    if (result.success) return found;
    for (const issue of result.error.issues) {
      const field = issue.path[0] as Field;
      if (touched[field] && !found[field]) found[field] = translateAuthMessage(t, issue.message);
    }
    return found;
  }, [email, password, touched, t]);

  return {
    email,
    password,
    errors,
    changeEmail: (value: string) => {
      setEmail(value);
      onEdit();
    },
    changePassword: (value: string) => {
      setPassword(value);
      onEdit();
    },
    fill: (nextEmail: string, nextPassword: string) => {
      setEmail(nextEmail);
      setPassword(nextPassword);
    },
    touch: (field: Field) => setTouched((prev) => ({ ...prev, [field]: true })),
    /** Marks both fields touched; true when the credentials pass the schema. */
    validate: () => {
      setTouched({ email: true, password: true });
      return SignInSchema.safeParse({ email, password }).success;
    },
  };
}
