import type { ReactNode } from 'react';

import { Label } from '@/components/ui/label';

type Props = { id: string; label: string; children: ReactNode };

/** One setting: the label on the left, the field with its hint on the right. */
export const BillingSettingsRow = ({ id, label, children }: Props) => (
  <div className="grid gap-1.5 border-b border-border px-5 py-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-6">
    <Label htmlFor={id} className="sm:pt-2.5">
      {label}
    </Label>
    <div className="grid content-start gap-2">{children}</div>
  </div>
);
