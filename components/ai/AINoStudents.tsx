import Link from 'next/link';
import { useTranslations } from 'next-intl';

/** Shown instead of the student tools when the user has no students yet. */
export function AINoStudents() {
  const t = useTranslations('AI');
  return (
    <div className="rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-6 text-center">
      <p className="text-[14px] text-[var(--ink-3)]">
        {t.rich('noStudents', {
          link: (chunks) => (
            <Link
              href="/dashboard/users/new"
              className="text-[var(--gold-2)] underline underline-offset-2"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
