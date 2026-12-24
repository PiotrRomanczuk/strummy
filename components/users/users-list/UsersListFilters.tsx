import { useTranslations } from 'next-intl';

import { FilterBar, FilterChipRow } from '@/components/shared/ListFilters';
import { ListFiltersForm, type FilterField } from '@/components/shared/ListFilters.Form';
import type { UserListFilters } from '@/lib/services/users-list-queries';

import { activeTabFor, filtersForTab, usersListHref, type StatusTab } from './users-list.helpers';

type Props = {
  filters: UserListFilters;
  /** Role list and the "Nieaktywni" tab are admin-only: a teacher's list holds only their students. */
  showRoleFilters?: boolean;
  /** Rows on screen, shown on the open tab (the other tabs' totals need a backend count). */
  count?: number;
};

const filterFields = (
  t: ReturnType<typeof useTranslations>,
  filters: UserListFilters,
  showRoleFilters: boolean
): FilterField[] => {
  const fields: FilterField[] = [
    {
      kind: 'search',
      name: 'search',
      placeholder: t('filterSearchPlaceholder'),
      ariaLabel: t('filterSearchAriaLabel'),
      value: filters.search,
      grow: true,
    },
  ];
  if (showRoleFilters) {
    fields.push({
      kind: 'select',
      name: 'role',
      ariaLabel: t('filterRoleAriaLabel'),
      // "unclaimed" is a tab (`role=shadow`), not a role choice.
      value: filters.role === 'shadow' ? '' : filters.role,
      options: [
        { value: '', label: t('filterAllRolesOption') },
        { value: 'student', label: t('filterStudentsOption') },
        { value: 'teacher', label: t('filterTeachersOption') },
        { value: 'admin', label: t('filterAdminsOption') },
      ],
    });
  }
  return fields;
};

/**
 * Design v2 1d on a phone: the search is a bare full-width field (no card), the tabs are
 * pills with "· count" (44 px tall on touch screens: `.ui-chip` / `.ui-tap` in design-tokens.css).
 */
const PHONE_FORM =
  'max-[860px]:!border-0 max-[860px]:!bg-transparent max-[860px]:!p-0 max-[860px]:[&_:is(input,select)]:!min-h-11 max-[860px]:[&_:is(input,select)]:!rounded-[10px] max-[860px]:[&_:is(input,select)]:!bg-[var(--card)] max-[860px]:[&_:is(input,select)]:!px-3.5 max-[860px]:[&_:is(input,select)]:!text-base';
const PHONE_TABS =
  "max-[860px]:!flex-nowrap max-[860px]:overflow-x-auto max-[860px]:pb-1 max-[860px]:[&>*]:shrink-0 max-[860px]:[&>*]:whitespace-nowrap max-[860px]:[&>a]:!rounded-full max-[860px]:[&>a]:!px-3.5 max-[860px]:[&>a]:!text-[13px] max-[860px]:[&>a>span]:!font-[family-name:var(--sans)] max-[860px]:[&>a>span]:!text-[13px] max-[860px]:[&>a>span]:!text-inherit max-[860px]:[&>a>span]:before:content-['·_']";

/** Search + role (admin) in the shared filter form, status tabs as chips below it. Same URL parameters as before. */
export const UsersListFilters = ({ filters, showRoleFilters = true, count = 0 }: Props) => {
  const t = useTranslations('Users');
  const current = activeTabFor(filters);
  const tabs: StatusTab[] = showRoleFilters
    ? ['active', 'unclaimed', 'inactive', 'archived']
    : ['active', 'unclaimed', 'archived'];

  const fields = filterFields(t, filters, showRoleFilters);

  return (
    <FilterBar>
      <ListFiltersForm
        key={`${filters.search ?? ''}|${filters.role ?? ''}`}
        basePath="/dashboard/users"
        current={{
          search: filters.search,
          role: filters.role,
          active: filters.active,
          studentStatus: filters.studentStatus,
        }}
        fields={fields}
        className={PHONE_FORM}
      />
      <FilterChipRow
        // One scrollable line on a phone: four tabs used to wrap onto a second row.
        className={PHONE_TABS}
        chips={tabs.map((tab) => ({
          key: tab,
          href: usersListHref(filtersForTab(filters, tab)),
          label: t(`tab.${tab}`),
          isActive: tab === current,
          count: tab === current ? count : undefined,
        }))}
      />
    </FilterBar>
  );
};
