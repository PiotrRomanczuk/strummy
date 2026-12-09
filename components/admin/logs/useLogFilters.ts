'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/** URL-backed log filters: level applies at once, the prefix after a short pause. */
export function useLogFilters(level: string, prefix: string) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(prefix);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hasFilter = level !== '' || prefix !== '' || text !== '';

  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (next: { level: string; prefix: string }) => {
    const params = new URLSearchParams();
    if (next.level) params.set('level', next.level);
    if (next.prefix) params.set('prefix', next.prefix);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };

  const onText = (value: string) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ level, prefix: value.trim() }), 350);
  };

  const clear = () => {
    clearTimeout(timer.current);
    setText('');
    apply({ level: '', prefix: '' });
  };
  return { text, hasFilter, apply, onText, clear };
}
