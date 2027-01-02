import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { FamilyBillingPage } from '@/components/billing/family/FamilyBilling.Page';
import { TeacherFinance } from '@/components/billing/finance/TeacherFinance';
import {
  parseFilter,
  parseStudentFilter,
  parseTab,
} from '@/components/billing/finance/teacher-finance.helpers';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getFamilyBilling } from '@/lib/services/billing/family-billing-queries';
import { parseMonth } from '@/lib/services/billing/teacher-finance-views.helpers';
import { getTeacherFinance } from '@/lib/services/billing/teacher-finance-queries';
import { getParentChildren, resolveActiveChildId } from '@/lib/services/parent-dashboard-queries';
import { themeFontClass } from '@/components/shared/fonts.constants';

type SearchParams = Promise<{ child?: string; tab?: string; filter?: string; month?: string }>;

/**
 * A student's own billing, or a parent's view of one child's (`?child=`) —
 * both for someone who is a student and a parent.
 * The admin gets the Finanse page (`?tab=`) instead; a teacher who is not one has
 * no billing page of their own.
 */
export default async function BillingPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, profileId, isAdmin, isStudent, isParent } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/billing');
  const { child: childParam, tab, filter, month } = await searchParams;
  if (isAdmin) {
    const finance = await getTeacherFinance({ profileId, isAdmin });
    return (
      <div className={themeFontClass}>
        <TeacherFinance
          finance={finance}
          tab={parseTab(tab)}
          filter={parseFilter(filter)}
          studentFilter={parseStudentFilter(filter)}
          month={parseMonth(month, finance.inflowMonth)}
        />
      </div>
    );
  }

  // A parent may also be a student: their own billing is the default, a
  // linked child's is one tab away (#1095).
  const children = isParent ? await getParentChildren(profileId) : [];
  const requestedChild = children.find((c) => c.id === childParam)?.id;
  const subjectId =
    requestedChild ?? (isStudent ? profileId : resolveActiveChildId(children, childParam));
  if (!subjectId) redirect('/dashboard');

  const [t, billing] = await Promise.all([getTranslations('Billing'), getFamilyBilling(subjectId)]);
  const childName = children.find((c) => c.id === subjectId)?.name;
  const subjects = [
    ...(isStudent ? [{ id: profileId, name: t('familySelf'), href: '/dashboard/billing' }] : []),
    ...children.map((c) => ({ id: c.id, name: c.name, href: `/dashboard/billing?child=${c.id}` })),
  ];

  return (
    <div className={themeFontClass}>
      <FamilyBillingPage
        billing={billing}
        subjects={subjects}
        activeId={subjectId}
        childName={childName}
      />
    </div>
  );
}
