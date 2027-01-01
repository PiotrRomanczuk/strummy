import { cn } from '@/lib/utils';

type Props = {
  label: string;
  local: string | null | undefined;
  remote: string | null | undefined;
  /** Shown for an empty value. */
  emptyLabel: string;
  /** Column names, repeated above each value on a phone. */
  columns: { local: string; remote: string };
};

const norm = (v: string | null | undefined): string => v?.trim() ?? '';

/** One field: Strummy vs Google. Differing rows are highlighted; two columns side by side on a phone. */
export function DiffRow({ label, local, remote, emptyLabel, columns }: Props) {
  const differs = norm(local) !== norm(remote);
  const cell = (value: string | null | undefined, column: string) => (
    <div
      className={cn(
        'px-3 py-2 text-[13px] text-[var(--ink)] max-md:rounded-[10px] max-md:border max-md:border-[var(--rule-2)]',
        differs && 'bg-[var(--gold-tint)] max-md:border-[var(--gold-dim)]'
      )}
    >
      <span className="block text-[11px] text-[var(--ink-3)] md:hidden">{column}</span>
      {norm(value) ? (
        <span className={cn('break-words', differs && 'font-semibold')}>{value}</span>
      ) : (
        <span className="text-[var(--ink-4)]">{emptyLabel}</span>
      )}
    </div>
  );
  return (
    <div
      data-testid="conflict-diff-row"
      data-differs={differs}
      className="grid grid-cols-2 gap-2 border-t border-[var(--rule-2)] px-4 py-2 md:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)] md:gap-0 md:p-0"
    >
      <div
        className={cn(
          'col-span-2 pt-1 font-[family-name:var(--mono)] text-[10px] uppercase tracking-[.12em] text-[var(--ink-4)] md:col-span-1 md:px-3 md:py-2.5 md:text-[13px] md:normal-case md:tracking-normal md:text-[var(--ink-3)]',
          differs && 'md:bg-[var(--gold-tint)]'
        )}
      >
        {label}
      </div>
      {cell(local, columns.local)}
      {cell(remote, columns.remote)}
    </div>
  );
}
