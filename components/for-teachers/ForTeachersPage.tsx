import { Suspense } from 'react';

import { PublicHeader } from '@/components/shared/PublicHeader';
import { Beta } from './sections/ForTeachersPage.Beta';
import { Closing } from './sections/ForTeachersPage.Closing';
import { DemoLink } from './sections/ForTeachersPage.DemoLink';
import { Does } from './sections/ForTeachersPage.Does';
import { Footer } from './sections/ForTeachersPage.Footer';
import { Opening } from './sections/ForTeachersPage.Opening';
import { Student } from './sections/ForTeachersPage.Student';
import { CONTAINER } from './sections/for-teachers-page.styles';
import { TeacherLeadForm } from './TeacherLeadForm';

export type ForTeachersPageProps = {
  isSignedIn: boolean;
  showLanguage: boolean;
  isDemoOffered: boolean;
};

/**
 * The page a teacher opens after a call. The source order is the phone's: the
 * form comes last, under the closing band. A desktop moves it into the first
 * grid row, beside the headline, so there is only ever one form.
 */
export const ForTeachersPage = ({
  isSignedIn,
  showLanguage,
  isDemoOffered,
}: ForTeachersPageProps) => (
  <>
    <PublicHeader
      isSignedIn={isSignedIn}
      showLanguage={showLanguage}
      showSignIn={false}
      showDemo={false}
    />
    <main className="grid grid-cols-[minmax(0,1fr)]">
      <Opening />
      <Does />
      <Student />
      <Beta />
      <Closing isDemoOffered={isDemoOffered} />

      {/* The wrapper spans the whole row, so only the card itself takes clicks. */}
      <div
        className={`${CONTAINER} pointer-events-none flex justify-end pt-5 pb-5 lg:col-start-1 lg:row-start-1 lg:self-start lg:py-14`}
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

      {isDemoOffered && (
        <DemoLink
          testId="for-teachers-demo-link"
          className="mx-5 mb-6 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-5 py-4 lg:hidden"
        />
      )}
      <Footer />
    </main>
  </>
);
