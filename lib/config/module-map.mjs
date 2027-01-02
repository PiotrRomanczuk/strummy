// Module map: which module owns each source file, and the order of the layers.
// Code ownership, read by the `module-boundaries` gate (scripts/ci/gates/) and
// nothing at run time. `lib/config/modules.ts` is the RUNTIME route registry
// (which pages and API routes a module switched off blocks); this file is the
// map of the CODE. Same ids where the concept is the same (`billing`, not
// "finance"); ROUTE_MODULE_OWNERS below names the map module of each id that
// exists only in modules.ts.
//
// Rule (structure.md S12): a file may import a module of its own layer or of a
// lower one, never a higher one. Modules in one layer (songs, lessons,
// exercises in `learning`) may import each other.
//
// Adding a path: put a pattern in PATHS before any broader one that would catch
// it. First match wins, so exceptions go above the rule they cut out of (for
// instance lib/config/student-features above lib/config/). A source file no
// pattern matches is reported as `unowned:` and fails the gate.

/** Layers bottom -> top. A layer imports only itself and the layers before it. */
export const LAYERS = [
  'platform', // UI kit, Supabase clients, logger, api helpers, shared hooks
  'users', // identity, roles, access, profiles, settings
  'tools', // music-theory libs, fretboard, chord map
  'ai', // AI providers, agents and their UI; lessons and songs call it
  'learning', // songs + lessons + exercises: one layer (FK cycle via lesson_songs)
  'assignments', // assignments, practice, skills, quizzes, checklists
  'billing', // packages, credits, invoices
  'integrations', // calendar, Drive, notifications, email, cron, webhooks, API keys
  'theory', // theory courses: imports below, imported by nobody
  'composition', // home/dashboard, admin panel, marketing, root pages, cross-module barrels
];

/** Module id -> its layer. */
export const MODULES = {
  platform: 'platform',
  users: 'users',
  tools: 'tools',
  ai: 'ai',
  songs: 'learning',
  lessons: 'learning',
  exercises: 'learning',
  assignments: 'assignments',
  billing: 'billing',
  integrations: 'integrations',
  theory: 'theory',
  admin: 'composition',
  dashboard: 'composition',
  marketing: 'composition',
  root: 'composition',
  barrels: 'composition',
};

/** Ids of lib/config/modules.ts that are not a map module -> the map module owning their code. */
export const ROUTE_MODULE_OWNERS = {
  repertoire: 'songs',
  practice: 'assignments',
  skills: 'assignments',
  fretboard: 'tools',
  calendar: 'integrations',
};

/** [pattern on the repo-relative path, module id]. Ordered: first match wins. */
export const PATHS = [
  // exceptions cut out of broader rules below
  [
    /^lib\/services\/(calcom|calendar|google-|webhook-renewal|sync-conflict|in-app-notice|in-app-notification|notification-|weekly-insights)/,
    'integrations',
  ],
  [/^lib\/services\/drive-video/, 'songs'],
  [/^lib\/services\/lesson-brief-build/, 'lessons'],
  [/^lib\/services\/admin-/, 'admin'],
  [/^(schemas|hooks)\/index\.ts$/, 'barrels'],
  [/^lib\/config\/student-features/, 'users'],
  [/^lib\/utils\/studentHealth/, 'users'],
  [/^lib\/storage\/avatar/, 'users'],
  [/^lib\/storage\/songCover/, 'songs'],
  [/^hooks\/useAI/, 'ai'],
  [/^hooks\/useLessonStats/, 'lessons'],
  [/^hooks\/useDashboardStats/, 'dashboard'],
  [/^components\/(settings|users\/student-detail)\/billing\//, 'billing'],
  // platform
  [/^components\/(ui|shared|providers|layout|navigation)\//, 'platform'],
  [
    /^lib\/(supabase|logger|api|config|database|animations|health|observability|utils)(\/|\.)/,
    'platform',
  ],
  [
    /^lib\/(env|fetch-with-timeout|google-http-timeout|query-client|site|api-client|supabase-browser|roleLabel)\./,
    'platform',
  ],
  [/^hooks\//, 'platform'],
  [/^schemas\/(CommonSchema\.ts$|shared\/)/, 'platform'],
  [/^types\/(database\.types|health|jest\.d|history\.types)\.ts$/, 'platform'],
  [/^app\/api\/health/, 'platform'],
  [/^app\/api\/[^/]+\.ts$/, 'platform'],
  // integrations
  [
    /^app\/api\/(cron|webhooks|api-keys|calendar|oauth2|notifications|auth\/google)(\/|$)/,
    'integrations',
  ],
  [/^app\/dashboard\/(calendar|notifications)/, 'integrations'],
  [
    /^app\/actions\/(api-keys|calendar|in-app-notifications|notification-preferences)/,
    'integrations',
  ],
  [/^components\/notifications\//, 'integrations'],
  [/^lib\/(cron|notifications|email|calendar)\//, 'integrations'],
  [/^lib\/(google|api-keys)\.ts$/, 'integrations'],
  [/^lib\/auth\/(google-|cron-auth)/, 'integrations'],
  [/^(schemas\/CalcomWebhookSchema|types\/notifications)/, 'integrations'],
  // billing
  [
    /^(app\/dashboard\/billing|components\/billing|lib\/invoicing|lib\/services\/billing)\//,
    'billing',
  ],
  [/^(app\/actions\/billing-|schemas\/BillingSchema)/, 'billing'],
  // theory
  [/^(app\/dashboard\/theory|components\/theory)\//, 'theory'],
  [
    /^(app\/actions\/theory-|lib\/services\/theory-|schemas\/TheoryLesson|types\/TheoryLesson)/,
    'theory',
  ],
  // ai
  [/^(app\/api\/ai|app\/dashboard\/ai|components\/ai|lib\/ai|app\/actions\/ai)(\/|\.|-|$)/, 'ai'],
  [/^app\/actions\/admin\/(prompts|ai-check)/, 'ai'],
  [/^app\/api\/admin\/song-chord-extract/, 'ai'],
  [/^lib\/(ai-models\.ts|demo\/demo-ai-conversation)/, 'ai'],
  // The demo identities: sign-in fills them in and the lock knows they are shared.
  [/^lib\/demo\/demo-accounts\.constants/, 'users'],
  [/^(lib\/services\/ai-|schemas\/PromptTemplate|types\/ai-)/, 'ai'],
  // exercises (song exercises list; requires songs in modules.ts)
  [/^(app\/dashboard\/exercises|components\/exercises)\//, 'exercises'],
  [/^schemas\/ExerciseListParams/, 'exercises'],
  // tools: fretboard, chord map, pattern exercises, music-theory libs
  [
    /^(app\/dashboard\/(fretboard|chord-map)|components\/(fretboard|chord-map)|app\/fretboard|lib\/exercises)\//,
    'tools',
  ],
  [/^(app\/actions\/fretboard-presets|lib\/services\/chord-map)/, 'tools'],
  [/^(schemas\/(Fretboard|Exercise)|types\/ChordAnalysis)/, 'tools'],
  [/^lib\/music-theory\/song-/, 'songs'],
  [/^lib\/music-theory\//, 'tools'],
  // assignments: assignments, practice, skills, quizzes, checklists
  [
    /^(app\/api\/assignments|app\/dashboard\/(assignments|practice|skills|my-skills)|components\/(assignments|practice|skills|curriculum))(\/|$)/,
    'assignments',
  ],
  [/^app\/actions\/(assignment|practice|chord-quiz|chord-srs|student-skills)/, 'assignments'],
  [
    /^lib\/services\/(assignment|practice|chord-quiz|chord-analytics|student-skills|checklist-exercises|piece-minutes)/,
    'assignments',
  ],
  [
    /^(schemas\/(Assignment|PracticeSession|ChordQuiz|StudentSkill)|types\/StudentSkills)/,
    'assignments',
  ],
  // lessons
  [
    /^(app\/api\/(lessons|transcripts|admin\/lessons|student\/lessons|teacher\/lessons)|app\/dashboard\/lessons|components\/lessons|lib\/lessons)(\/|$)/,
    'lessons',
  ],
  [/^(app\/actions\/lesson-|lib\/access\/lesson-access)/, 'lessons'],
  [/^lib\/services\/(lesson|lessons-queries|next-lesson|recurring)/, 'lessons'],
  [/^(schemas\/(Lesson|RecurringLesson)|types\/Lesson)/, 'lessons'],
  // songs: songs, repertoire, Spotify, song videos and their posts (Production tab), data quality
  [
    /^(app\/api\/(song|spotify|drive|external\/songs|repertoire|student\/song-status-history)|app\/dashboard\/(songs|repertoire)|components\/(songs|repertoire)|lib\/(songs|repertoire-stats|song-suggestions|private-data))(\/|$)/,
    'songs',
  ],
  [
    /^app\/api\/admin\/(drive-sync|drive-videos|spotify-enrich|youtube-suggest|repertoire-stats)/,
    'songs',
  ],
  [
    /^(app\/dashboard\/admin\/(drive-videos|recording-path|spotify-connect|repertoire-stats)|components\/admin\/repertoire-stats)/,
    'songs',
  ],
  [/^lib\/(spotify|spotify-token-handoff|spotify-user)\.ts$/, 'songs'],
  [/^lib\/services\/(song|repertoire|enhanced-spotify|data-quality)/, 'songs'],
  [
    /^(lib\/access\/(drive-file-entity-access|song-author|song-content-author)|lib\/(content|data-quality)\/|components\/data-quality\/)/,
    'songs',
  ],
  [/^app\/actions\/(song|repertoire|import-csv|parse-text|get-authors)/, 'songs'],
  [
    /^schemas\/(Song|StudentRepertoire|CsvSongImport|ExternalSong|DriveFile|UserFavorite|PracticeTempo|ContentPost|HashtagSet)/,
    'songs',
  ],
  [
    /^types\/(Song|FavoritesSong|StudentRepertoire|DriveFile|spotify|ContentPost|HashtagSet)/,
    'songs',
  ],
  // users: identity and access
  [/^lib\/services\/student-export\//, 'users'],
  [
    /^(app\/api\/(users|profiles|students|teachers|teacher\/students|admin\/users|exports|cohorts|student)|app\/dashboard\/(users|profile|settings)|app\/\(auth\)|app\/auth|app\/onboarding|components\/(users|auth|settings|onboarding))(\/|$)/,
    'users',
  ],
  [
    /^app\/actions\/(account|identity|profile-settings|parent-link|teacher-student-links|student-features|student-management|onboarding|admin\/lockout)/,
    'users',
  ],
  // The session seam wraps the auth server and knows no profile: as low as lib/supabase.
  [/^lib\/auth\/session(-proxy|-user)?\./, 'platform'],
  [/^lib\/(auth|access)\//, 'users'],
  [/^lib\/getUserWithRolesSSR\./, 'users'],
  [
    /^lib\/services\/(account-|auth-account|existing-account|expected-profile|import-utils|invite-status|profile-email|profile-self|shadow-profile|student-(auth|email|feature|parent|private|detail|health|activity)|teacher-(student|invite|performance)|user[.-]|users-list|parent-|cohort|fetch-all-rows|paged-rows|db-error)/,
    'users',
  ],
  [
    /^schemas\/(Auth|InviteUser|Onboarding|ParentLink|Profile|Settings|User|UsersListParams|DashboardUserAction|StudentIntake|StartDate)/,
    'users',
  ],
  [/^types\/(User|auth|onboarding|ParentProfile)/, 'users'],
  // composition: admin panel, dashboard home, marketing, root pages
  [
    /^(app\/dashboard\/(admin|logs|tasks)|app\/api\/(admin|content|database|widget|external\/database)|app\/actions\/admin\/|components\/(admin|debug|lab|history))/,
    'admin',
  ],
  [/^lib\/services\/(system-logs|teacher-leads)/, 'admin'],
  [/^app\/actions\/(tasks|teacher-leads|topbar-search)/, 'admin'],
  [/^schemas\/(ActivityLog|TeacherLead|Task|PersonalTask)/, 'admin'],
  [
    /^(app\/dashboard\/[^/]+\.tsx?$|app\/api\/dashboard|components\/dashboard|app\/actions\/(student|teacher)\/)/,
    'dashboard',
  ],
  [
    /^lib\/services\/(student-home|teacher-dashboard|admin-dashboard|cohort-analytics)/,
    'dashboard',
  ],
  [
    /^(app\/(for-teachers|pokaz|privacy|unsubscribe|beta)|components\/(landing|for-teachers|demo)|lib\/demo|schemas\/ContactForm)/,
    'marketing',
  ],
  [/^app\/[^/]+\.tsx?$/, 'root'],
];
