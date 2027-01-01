import { PublicHeader } from '@/components/shared/PublicHeader';
import { Beta } from './sections/ForTeachersPage.Beta';
import { Booking } from './sections/ForTeachersPage.Booking';
import { Closing } from './sections/ForTeachersPage.Closing';
import { DemoLink } from './sections/ForTeachersPage.DemoLink';
import { Does } from './sections/ForTeachersPage.Does';
import { Footer } from './sections/ForTeachersPage.Footer';
import { Opening } from './sections/ForTeachersPage.Opening';
import { Student } from './sections/ForTeachersPage.Student';

export type ForTeachersPageProps = {
  isSignedIn: boolean;
  showLanguage: boolean;
  isDemoOffered: boolean;
};

/**
 * The page a teacher opens after a call. The source order is a desktop's reading
 * order: opening, then the form beside it, then the rest. A phone moves the form
 * (and the demo link under it) below the closing band with `order`, so there is
 * only ever one form; keyboard users on a phone still meet it second.
 *
 * No `<main>` here: the app shell already wraps the route in one.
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
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <Opening />
      <Booking />
      <Does />
      <Student />
      <Beta />
      <Closing isDemoOffered={isDemoOffered} />
      {isDemoOffered && (
        <DemoLink
          testId="for-teachers-demo-link"
          className="order-2 mx-5 mb-6 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-5 py-4 lg:hidden"
        />
      )}
    </div>
    <Footer />
  </>
);
