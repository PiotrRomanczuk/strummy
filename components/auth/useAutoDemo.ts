'use client';

import { useEffect, useRef, useState } from 'react';
import { DEMO_PASSWORD, DEMO_TEACHER_EMAIL } from '@/lib/demo/demo-accounts.constants';

/**
 * `?demo=true`: signs into the demo studio once, without showing the form.
 * Returns true while that runs; when it fails the form comes back with the error.
 */
export function useAutoDemo(
  isDemoEntry: boolean,
  submit: (email: string, password: string) => Promise<boolean>
): boolean {
  const hasStarted = useRef(false);
  const [isRunning, setIsRunning] = useState(isDemoEntry);

  useEffect(() => {
    if (!isDemoEntry || hasStarted.current) return;
    hasStarted.current = true;
    void submit(DEMO_TEACHER_EMAIL, DEMO_PASSWORD).then((isOk) => !isOk && setIsRunning(false));
  }, [isDemoEntry, submit]);

  return isRunning;
}
