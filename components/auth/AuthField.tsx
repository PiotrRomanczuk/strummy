'use client';

import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export const AUTH_LABEL =
  'font-mono text-[11px] font-normal uppercase tracking-[.12em] text-[var(--ink-4)]';
export const AUTH_INPUT = 'bg-[var(--paper)] max-md:h-12';

/** Validation line under a field, announced as an alert; renders nothing without a message. */
export function AuthFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="m-0 text-[13px] text-[var(--danger)]" role="alert">
      {message}
    </p>
  );
}

interface AuthFieldProps extends Omit<React.ComponentProps<'input'>, 'id' | 'className'> {
  id: string;
  label: string;
  /** Validation message under the field (announced as an alert). */
  error?: string;
  className?: string;
  /** Layout classes for the input itself (e.g. `text-ellipsis`). */
  inputClassName?: string;
}

/** Labelled text input of the account screens: v2 `Input`, mono label, error line. */
export function AuthField({
  id,
  label,
  error,
  className,
  inputClassName,
  ...props
}: AuthFieldProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Label htmlFor={id} className={AUTH_LABEL}>
        {label}
      </Label>
      <Input
        id={id}
        name={id}
        aria-invalid={!!error}
        className={cn(AUTH_INPUT, inputClassName)}
        {...props}
      />
      <AuthFieldError message={error} />
    </div>
  );
}
