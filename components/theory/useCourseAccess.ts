'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { grantCourseAccess, revokeCourseAccess } from '@/app/dashboard/theory/actions';
import type { CourseAccessRecord, CourseAccessStudent } from './theory.types';

export type AccessNotice = { tone: 'ok' | 'error'; text: string };

export const displayName = (p: { full_name: string | null; email: string }) =>
  p.full_name ?? p.email;

/** State and actions of the "Student access" card; every action ends in a visible notice. */
export function useCourseAccess(
  courseId: string,
  accessList: CourseAccessRecord[],
  students: CourseAccessStudent[]
) {
  const t = useTranslations('Theory');
  const [selectedId, setSelectedId] = useState('');
  const [isGranting, setIsGranting] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<AccessNotice | null>(null);

  const withAccess = new Set(accessList.map((a) => a.profile_id));
  const available = students.filter((s) => !withAccess.has(s.id));

  async function run(action: () => Promise<{ success?: boolean }>, okText: string) {
    try {
      const result = await action();
      const ok = result.success === true;
      setNotice(
        ok ? { tone: 'ok', text: okText } : { tone: 'error', text: t('accessManagerError') }
      );
      return ok;
    } catch {
      setNotice({ tone: 'error', text: t('accessManagerError') });
      return false;
    }
  }

  async function grant() {
    const student = available.find((s) => s.id === selectedId);
    if (!student) return;
    setIsGranting(true);
    const ok = await run(
      () => grantCourseAccess(courseId, [student.id]),
      t('accessManagerGranted', { name: displayName(student) })
    );
    if (ok) setSelectedId('');
    setIsGranting(false);
  }

  async function revoke(record: CourseAccessRecord) {
    setRevokingId(record.profile_id);
    const name = record.user ? displayName(record.user) : t('accessManagerUnknownName');
    await run(
      () => revokeCourseAccess(courseId, record.profile_id),
      t('accessManagerRevoked', { name })
    );
    setRevokingId(null);
    setConfirmingId(null);
  }

  return {
    available,
    selectedId,
    setSelectedId,
    isGranting,
    confirmingId,
    setConfirmingId,
    revokingId,
    notice,
    setNotice,
    grant,
    revoke,
  };
}
