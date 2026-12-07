'use client';

import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';

import { cn } from '@/lib/utils';

/**
 * Design v2 1c: the default (`plain`) is the unchanged sentence-case label, safe beside
 * checkboxes, switches and radios. `variant="field"` opts into the mono-caps label above a field.
 */
function Label({
  className,
  variant = 'plain',
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root> & {
  variant?: 'field' | 'plain';
}) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      data-variant={variant}
      className={cn(
        'flex items-center gap-2 select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
        variant === 'field'
          ? 'font-mono text-[10px] leading-none font-medium tracking-[0.12em] text-muted-foreground uppercase'
          : 'text-sm leading-none font-medium',
        className
      )}
      {...props}
    />
  );
}

/** Text under a field: a hint (muted) or an error message (red). Link it with `aria-describedby`. */
function FieldMessage({
  className,
  tone = 'hint',
  ...props
}: React.ComponentProps<'p'> & { tone?: 'hint' | 'error' }) {
  return (
    <p
      data-slot="field-message"
      data-tone={tone}
      className={cn(
        'mt-1.5 text-[12.5px]',
        tone === 'error' ? 'text-destructive' : 'text-muted-foreground',
        className
      )}
      {...props}
    />
  );
}

export { Label, FieldMessage };
