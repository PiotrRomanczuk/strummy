'use client';

import { StudentFieldsBilling } from './StudentFields.Billing';
import { StudentFieldsContact } from './StudentFields.Contact';
import { StudentFieldsIdentity } from './StudentFields.Identity';
import { StudentFieldsSchedule } from './StudentFields.Schedule';
import type { StudentSectionProps } from './student-fields.shared';

/** Sections I–IV of the "Add student" form (Identity / Contact / Schedule / Billing). */
export const CreateStudentFormFields = ({
  values,
  onChange,
  errors,
  canSetRate,
}: StudentSectionProps & { canSetRate: boolean }) => (
  <>
    <StudentFieldsIdentity values={values} onChange={onChange} errors={errors} />
    <StudentFieldsContact {...{ values, onChange, errors }} isInvitedOnPayment={canSetRate} />
    <StudentFieldsSchedule values={values} onChange={onChange} errors={errors} />
    <StudentFieldsBilling {...{ values, onChange, errors, canSetRate }} />
  </>
);
