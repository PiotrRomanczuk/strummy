// Mount both directions inside a DesignCanvas with artboards.

const App = () => {
  const [fbStyle, setFbStyle] = React.useState('engraved');
  // Listen for style changes from the Tweaks panel
  React.useEffect(() => {
    const handler = (e) => {
      if (e.detail && e.detail.fbStyle) setFbStyle(e.detail.fbStyle);
    };
    window.addEventListener('fb-style-change', handler);
    return () => window.removeEventListener('fb-style-change', handler);
  }, []);
  return (
  <DesignCanvas>
    <DCSection id="landing" title="Landing Page" subtitle="Strummy.app — editorial light, warm tone · Desktop + Mobile">
      <DCArtboard id="landing-desktop" label="Desktop · 1440 wide · full scroll" width={1440} height={5400}>
        <LandingPageDesktop />
      </DCArtboard>
      <DCArtboard id="landing-mobile" label="Mobile · 390 wide" width={390} height={3600}>
        <LandingPageMobile />
      </DCArtboard>
    </DCSection>
    <DCSection id="fretboard" title="Fretboard Explorer" subtitle="Desktop (1440 × 1024) · Mobile (390 × 844) · Interactive — pick a key & scale">
      <DCArtboard id="fb-desktop" label="Desktop · 3-column · Editorial Light" width={1440} height={1024}>
        <FretboardExplorer fretboardStyle={fbStyle} />
      </DCArtboard>
      <DCArtboard id="fb-mobile" label="Mobile · Stacked · Landscape hint" width={390} height={844}>
        <FretboardExplorerMobile fretboardStyle={fbStyle} />
      </DCArtboard>
    </DCSection>
    <DCSection id="dashboards" title="Role-Specific Dashboards" subtitle="One hero per role · String-vibration ambient · Fret-progress · Tab-rule dividers · Mobile-first">
      <DCArtboard id="student-desktop" label="Student · Desktop · 1440 × 1024 — practice hero" width={1440} height={1024}>
        <StudentDashboard />
      </DCArtboard>
      <DCArtboard id="student-mobile" label="Student · Mobile · 390 × 844" width={390} height={844}>
        <StudentDashboardMobile />
      </DCArtboard>
      <DCArtboard id="teacher-desktop" label="Teacher · Desktop · 1440 × 1024 — day-spine schedule" width={1440} height={1024}>
        <TeacherDashboardNew />
      </DCArtboard>
      <DCArtboard id="teacher-mobile" label="Teacher · Mobile · 390 × 844" width={390} height={844}>
        <TeacherDashboardMobile />
      </DCArtboard>
      <DCArtboard id="admin-desktop" label="Admin · Desktop · 1440 × 1024 — pulse + at-risk" width={1440} height={1024}>
        <AdminDashboard />
      </DCArtboard>
      <DCArtboard id="admin-mobile" label="Admin · Mobile · 390 × 844" width={390} height={844}>
        <AdminDashboardMobile />
      </DCArtboard>
    </DCSection>
    <DCSection id="teacher-old" title="Teacher (earlier directions)" subtitle="Desktop · 1440 × 1024 · two A/B directions kept for reference">
      <DCArtboard id="safe" label="A · Editorial Light — safe" width={1440} height={1024}>
        <DirectionA />
      </DCArtboard>
      <DCArtboard id="bold" label="B · Music Manuscript — bold" width={1440} height={1024}>
        <DirectionB />
      </DCArtboard>
    </DCSection>
    <DCSection id="lesson-mgmt" title="Lesson Management" subtitle="List ↔ detail · wired in-app with sidebar shell · click any row">
      <DCArtboard id="lesson-list-desk" label="Lessons · List · Desktop" width={1440} height={1024}>
        <LessonApp role="teacher" initial="list" />
      </DCArtboard>
      <DCArtboard id="lesson-detail-desk" label="Lesson detail · #042 Blackbird · Desktop" width={1440} height={1024}>
        <LessonApp role="teacher" initial="detail" initialLessonId="L-042" />
      </DCArtboard>
      <DCArtboard id="lesson-list-mobile" label="Lessons · List · Mobile" width={390} height={844}>
        <LessonAppMobile role="teacher" initial="list" />
      </DCArtboard>
      <DCArtboard id="lesson-detail-mobile" label="Lesson detail · Mobile" width={390} height={844}>
        <LessonAppMobile role="teacher" initial="detail" initialLessonId="L-042" />
      </DCArtboard>
      <DCArtboard id="lesson-list-student" label="Student role · Lessons list" width={1440} height={1024}>
        <LessonApp role="student" initial="list" />
      </DCArtboard>
    </DCSection>
    <DCSection id="student-detail" title="Student Detail" subtitle="Teacher's view of one student · overview · lessons · repertoire · practice log">
      <DCArtboard id="student-detail-desk" label="Emma Johnson · Overview · Desktop" width={1440} height={1400}>
        <StudentDetail studentId="s1" width={1440} height={1400} />
      </DCArtboard>
      <DCArtboard id="student-detail-at-risk" label="Carlos Reyes · At-risk · Desktop" width={1440} height={1400}>
        <StudentDetail studentId="s2" width={1440} height={1400} />
      </DCArtboard>
    </DCSection>
    <DCSection id="song-detail" title="Song / Repertoire Detail" subtitle="Chord chart · tab · lyrics · assign to student · usage stats">
      <DCArtboard id="song-detail-desk" label="Hotel California · Chords view · Desktop" width={1440} height={1300}>
        <SongDetail width={1440} height={1300} />
      </DCArtboard>
    </DCSection>
    <DCSection id="assignments" title="Assignments" subtitle="Teacher: assign + review · Student: inbox + submit">
      <DCArtboard id="asg-teacher" label="Teacher · Assignment management · Desktop" width={1440} height={1024}>
        <AssignmentsTeacher width={1440} height={1024} />
      </DCArtboard>
      <DCArtboard id="asg-student" label="Student · Assignment inbox + submit · Desktop" width={1440} height={1024}>
        <AssignmentsStudent width={1440} height={1024} />
      </DCArtboard>
    </DCSection>
    <DCSection id="auth" title="Authentication" subtitle="Sign in · magic link sent · role select">
      <DCArtboard id="auth-signin" label="Sign in · email + magic link + SSO" width={1280} height={800}>
        <AuthSignIn width={1280} height={800} />
      </DCArtboard>
      <DCArtboard id="auth-sent" label="Magic link sent · check your inbox" width={1280} height={800}>
        <AuthMagicLinkSent width={1280} height={800} />
      </DCArtboard>
      <DCArtboard id="auth-role" label="Role select · teacher · student · parent" width={1280} height={800}>
        <AuthRoleSelect width={1280} height={800} />
      </DCArtboard>
    </DCSection>
    <DCSection id="onboarding" title="Onboarding" subtitle="Teacher studio setup · Student goals + level">
      <DCArtboard id="onb-teacher" label="Teacher · Step 2 of 5 — Studio info" width={1280} height={800}>
        <OnboardTeacher width={1280} height={800} />
      </DCArtboard>
      <DCArtboard id="onb-student" label="Student · Step 2 of 4 — Level + goals" width={1280} height={800}>
        <OnboardStudent width={1280} height={800} />
      </DCArtboard>
    </DCSection>
    <DCSection id="settings" title="Settings" subtitle="Studio admin · billing · members · branding · integrations">
      <DCArtboard id="settings-billing" label="Settings · Billing (default tab)" width={1440} height={1024}>
        <SettingsApp width={1440} height={1024} tab="billing" />
      </DCArtboard>
      <DCArtboard id="settings-members" label="Settings · Members" width={1440} height={1024}>
        <SettingsApp width={1440} height={1024} tab="members" />
      </DCArtboard>
      <DCArtboard id="settings-branding" label="Settings · Branding" width={1440} height={1024}>
        <SettingsApp width={1440} height={1024} tab="branding" />
      </DCArtboard>
      <DCArtboard id="settings-integrations" label="Settings · Integrations" width={1440} height={1024}>
        <SettingsApp width={1440} height={1024} tab="integrations" />
      </DCArtboard>
    </DCSection>
    <DCSection id="notifications" title="Notifications / Activity" subtitle="Full-pane activity feed with filters + daily digest rail">
      <DCArtboard id="notifs-desk" label="Activity · Desktop" width={1440} height={1024}>
        <NotificationsPane width={1440} height={1024} />
      </DCArtboard>
      <DCArtboard id="notifs-mobile" label="Activity · Mobile" width={390} height={844}>
        <NotificationsPaneMobile />
      </DCArtboard>
    </DCSection>
    <DCSection id="states" title="Empty + Loading States" subtitle="Teacher dashboard before any students · skeletons during load">
      <DCArtboard id="state-empty" label="Empty · brand-new teacher, no students yet" width={1440} height={1024}>
        <EmptyTeacherDash width={1440} height={1024} />
      </DCArtboard>
      <DCArtboard id="state-loading" label="Loading skeleton · 'Tuning up\u2026'" width={1440} height={1024}>
        <LoadingTeacherDash width={1440} height={1024} />
      </DCArtboard>
    </DCSection>
    <DCSection id="tablet" title="Tablet — iPad on music stand" subtitle="Landscape 1180 \u00d7 820 · LIVE lesson view · readable from 3 feet">
      <DCArtboard id="tablet-live" label="iPad \u00b7 Live lesson \u00b7 Big chord cards + timer" width={1220} height={860}>
        <TabletLiveLesson width={1180} height={820} />
      </DCArtboard>
    </DCSection>
    <DCSection id="parent" title="Parent View" subtitle="How is my kid doing? Practice log · upcoming lessons · teacher's notes · billing">
      <DCArtboard id="parent-desk" label="Parent dashboard \u00b7 Jenny J. \u2192 Lily P." width={1440} height={1024}>
        <ParentDash width={1440} height={1024} />
      </DCArtboard>
    </DCSection>
    <DCSection id="song-form" title="Song Form" subtitle="Most field-heavy form in the app · Create/Edit · Spotify-assisted">
      <DCArtboard id="form-a" label="A · Editorial single-page — desktop" width={1440} height={1200}>
        <SongFormA />
      </DCArtboard>
      <DCArtboard id="form-b" label="B · Music Manuscript — desktop" width={1440} height={1200}>
        <SongFormB />
      </DCArtboard>
      <DCArtboard id="form-mobile" label="C · Step wizard — mobile (390 × 844)" width={390} height={844}>
        <SongFormMobile />
      </DCArtboard>
    </DCSection>
  </DesignCanvas>
  );
};

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
