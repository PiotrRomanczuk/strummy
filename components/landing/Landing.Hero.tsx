import { BrowserFrame } from './Landing.frames';
import { HeroFloatChord, HeroFloatActivity } from './Landing.Hero.Floats';
import { HeroCopy } from './Landing.Hero.Copy';
import { HeroDashboard } from './Landing.HeroDashboard';
import { LandingContainer } from './Landing.primitives';
import { LandingEnter } from './Landing.Reveal';

/** Split-screen hero: serif typography + role toggle left, mock dashboard in a browser frame right. */
export const LandingHero = () => (
  <div className="relative overflow-hidden pt-8 pb-16 min-[861px]:pt-16 min-[861px]:pb-24">
    <LandingContainer>
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 min-[1081px]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] min-[1081px]:gap-14">
        <LandingEnter fade={false}>
          <HeroCopy />
        </LandingEnter>

        <LandingEnter delay={0.15}>
          <div className="relative">
            <div className="pointer-events-none absolute -inset-x-10 -inset-y-20 bg-[radial-gradient(50%_55%_at_55%_45%,var(--gold-tint),transparent_70%)] opacity-90" />
            <div className="relative z-[1]">
              <BrowserFrame url="strummy.online/dashboard">
                <HeroDashboard />
              </BrowserFrame>
            </div>

            <HeroFloatChord />
            <HeroFloatActivity />
          </div>
        </LandingEnter>
      </div>
    </LandingContainer>
  </div>
);
