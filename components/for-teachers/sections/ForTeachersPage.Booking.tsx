import { Suspense } from 'react';

import { TeacherLeadForm } from '../TeacherLeadForm';
import { CONTAINER } from './for-teachers-page.styles';

/**
 * The one booking form. It follows the opening section in the source; a phone
 * shows it last, under the closing band (`order-1`), a desktop lays it over the
 * right-hand side of the first grid row.
 */
export const Booking = () => (
  // The wrapper spans the whole row, so only the card itself takes clicks.
  <div
    className={`${CONTAINER} pointer-events-none order-1 flex justify-end pt-5 pb-5 lg:order-none lg:col-start-1 lg:row-start-1 lg:self-start lg:py-14`}
  >
    <div
      id="umow"
      className="pointer-events-auto w-full rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-4 py-5 lg:w-[460px] lg:p-[26px]"
    >
      {/* useSearchParams() reads the campaign source, so the form needs a
          boundary or the whole route opts out of static rendering. */}
      <Suspense fallback={null}>
        <TeacherLeadForm />
      </Suspense>
    </div>
  </div>
);
