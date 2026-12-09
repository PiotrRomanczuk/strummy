'use client';

import { Loader2 } from 'lucide-react';

interface AuthWaitProps {
  /** One sentence, e.g. "Wczytywanie…". */
  title: string;
  /** Optional second line in a lighter tone. */
  hint?: string;
}

/** Design v2 waiting state inside the account card: spinner + one sentence. */
export function AuthWait({ title, hint }: AuthWaitProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center gap-3.5 py-9 text-center text-sm text-[var(--ink-3)]"
      data-testid="auth-wait"
    >
      <Loader2 className="h-[26px] w-[26px] animate-spin text-[var(--gold-2)]" aria-hidden="true" />
      <div>
        <div className="font-medium text-[var(--ink)]">{title}</div>
        {hint && <div className="mt-1 text-[13px]">{hint}</div>}
      </div>
    </div>
  );
}
