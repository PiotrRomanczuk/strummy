'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { parseStudentTab, studentTabHref, type StudentTabKey } from './student-detail-tab.helpers';

/**
 * The active tab of the student card lives in the address (`?tab=lessons`):
 * a refresh keeps it, a link can open it, and "back" returns to the previous
 * one. Each change is a history entry; scroll position is left alone.
 */
export const useStudentTab = (allowed: readonly StudentTabKey[]) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = parseStudentTab(searchParams?.get('tab'), allowed);

  const selectTab = useCallback(
    (next: StudentTabKey) => {
      router.push(studentTabHref(pathname, searchParams?.toString() ?? '', next), {
        scroll: false,
      });
    },
    [router, pathname, searchParams]
  );

  return [tab, selectTab] as const;
};
