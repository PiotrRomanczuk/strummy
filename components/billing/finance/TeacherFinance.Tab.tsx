import type { TeacherFinance as TeacherFinanceData } from '@/lib/services/billing/teacher-finance.helpers';

import { TeacherFinanceDue } from './TeacherFinance.Due';
import { TeacherFinanceIncome } from './TeacherFinance.Income';
import { TeacherFinanceLists } from './TeacherFinance.Lists';
import { TeacherFinanceStats } from './TeacherFinance.Stats';
import { TeacherFinanceStudents } from './TeacherFinance.Students';
import type { DueFilter, FinanceTab, StudentFilter } from './teacher-finance.helpers';

type Props = {
  finance: TeacherFinanceData;
  tab: FinanceTab;
  filter: DueFilter;
  studentFilter: StudentFilter;
  month?: string;
};

/** The body of the active tab. */
export const TeacherFinanceTab = ({ finance, tab, filter, studentFilter, month }: Props) => {
  if (tab === 'due') return <TeacherFinanceDue finance={finance} filter={filter} />;
  if (tab === 'students')
    return <TeacherFinanceStudents finance={finance} filter={studentFilter} />;
  if (tab === 'income') {
    return <TeacherFinanceIncome finance={finance} month={month ?? finance.inflowMonth} />;
  }
  return (
    <>
      <TeacherFinanceStats finance={finance} />
      <TeacherFinanceLists finance={finance} />
    </>
  );
};
