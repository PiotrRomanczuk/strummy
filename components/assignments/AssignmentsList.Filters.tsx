'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import type { StudentOption } from '@/lib/services/lesson-form-data';

import { assignmentsHref, type AssignmentsHrefState } from './assignment-href.helpers';

type Props = {
  current: AssignmentsHrefState;
  students?: StudentOption[];
};

/** Search by title (Enter) and a student filter; both live in `?q=` / `?student=`. */
export const AssignmentsFilters = ({ current, students }: Props) => {
  const t = useTranslations('Assignments');
  const router = useRouter();
  const [query, setQuery] = useState(current.q ?? '');

  const apply = (next: Partial<AssignmentsHrefState>) =>
    router.push(assignmentsHref(next, current));

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <form
        role="search"
        className="relative min-w-0 flex-1 basis-48"
        onSubmit={(e) => {
          e.preventDefault();
          apply({ q: query.trim() || undefined });
        }}
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('listSearchPlaceholder')}
          aria-label={t('listSearchAriaLabel')}
          className="pl-9"
        />
      </form>
      {students && students.length > 0 && (
        <select
          value={current.studentId ?? ''}
          onChange={(e) => apply({ studentId: e.target.value || undefined })}
          aria-label={t('listFilterByStudentAriaLabel')}
          className="border-input bg-background h-11 w-full rounded-lg border px-3 text-sm sm:w-52"
        >
          <option value="">{t('listAllStudentsOption')}</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name ?? s.email}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};
