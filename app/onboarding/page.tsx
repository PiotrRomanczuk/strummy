import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { redirect } from 'next/navigation';

import { Onboarding } from '@/components/onboarding';
import { OnboardingBoundary } from '@/components/onboarding/OnboardingBoundary';
import { OnboardingPending } from '@/components/onboarding/OnboardingPending';
import { isSkillLevel } from '@/components/onboarding/onboarding.helpers';
import { createClient } from '@/lib/supabase/server';
import { isPasswordPending } from '@/lib/auth/password-pending';
import type { OnboardingRole, SkillLevel } from '@/types/onboarding';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500'],
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz'],
  display: 'swap',
});

type OnboardingProfile = {
  is_student: boolean | null;
  is_teacher: boolean | null;
  is_admin: boolean | null;
  is_parent: boolean | null;
  onboarding_completed: boolean | null;
  skill_level: string | null;
} | null;

type OnboardingView =
  | { kind: 'dashboard' }
  | { kind: 'pending' }
  | { kind: 'wizard'; lockedRole?: OnboardingRole; initialSkillLevel?: SkillLevel };

function onboardingView(profile: OnboardingProfile): OnboardingView {
  // Staff never onboard here; a student who has answered already goes straight
  // to the dashboard. A student who was invited by their teacher (role set by
  // the claim) still gets the journey step once — level and goals are what the
  // teacher invited them to tell us — but never the role step.
  const isStaff = profile?.is_teacher || profile?.is_admin;
  const isOnboardedStudent = profile?.is_student && profile.onboarding_completed;
  // A parent invited by the teacher has nothing to answer here — and must never
  // see the role step, which would let them make themselves a teacher.
  const isInvitedParent = profile?.is_parent && !profile.is_student;
  if (isStaff || isOnboardedStudent || isInvitedParent) return { kind: 'dashboard' };
  // Finished the wizard but still role-less = asked to teach, awaiting an
  // admin. Onboarding never grants the teacher role, so nothing to answer again.
  if (!profile?.is_student && profile?.onboarding_completed) return { kind: 'pending' };
  // The wizard starts from the level a teacher or Cal.com already stored, so
  // a student who leaves it alone does not overwrite it with "beginner".
  const storedLevel = profile?.skill_level;
  return {
    kind: 'wizard',
    lockedRole: profile?.is_student ? 'student' : undefined,
    initialSkillLevel: isSkillLevel(storedLevel) ? storedLevel : undefined,
  };
}

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }
  // An invitee who left before choosing a password sets it first, so the
  // rail's "Password ✓" is true and the account survives the session (#3732).
  if (isPasswordPending(user)) {
    redirect('/accept-invitation');
  }

  // `profiles.id` is an independent PK from `auth.uid()` since the July 27
  // rebuild — `user.id` here is the auth session id, so match on `user_id`.
  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'is_student, is_teacher, is_admin, is_parent, onboarding_completed, full_name, skill_level'
    )
    .eq('user_id', user.id)
    .single();

  const view = onboardingView(profile);
  if (view.kind === 'dashboard') redirect('/dashboard');

  const firstName =
    user.user_metadata?.first_name ||
    user.user_metadata?.full_name?.split(' ')[0] ||
    profile?.full_name?.split(' ')[0];

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <OnboardingBoundary>
        {view.kind === 'pending' ? (
          <OnboardingPending />
        ) : (
          <Onboarding
            firstName={firstName}
            lockedRole={view.lockedRole}
            initialSkillLevel={view.initialSkillLevel}
          />
        )}
      </OnboardingBoundary>
    </div>
  );
}
