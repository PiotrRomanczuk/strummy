"""Download Claude Design project files through a project-scoped serve token (token from env, never printed)."""
import json, os, subprocess, sys, urllib.parse, urllib.request
from pathlib import Path

DEST = Path(sys.argv[1])
SA = ["Chord Quiz Design", "Strummy - Admin Dashboard", "Strummy - Admin Dashboard Mobile", "Strummy - Assignment Form",
      "Strummy - Assignments Student", "Strummy - Assignments Teacher", "Strummy - Auth Magic Link Sent",
      "Strummy - Auth Role Select", "Strummy - Auth Sign In", "Strummy - Fretboard Explorer",
      "Strummy - Fretboard Explorer Mobile", "Strummy - Landing Page Desktop", "Strummy - Lesson Detail",
      "Strummy - Lesson Detail Mobile", "Strummy - Lesson Form", "Strummy - Lesson List", "Strummy - Lesson List Mobile",
      "Strummy - Lesson List Student", "Strummy - Notifications Mobile", "Strummy - Onboarding Student",
      "Strummy - Onboarding Teacher", "Strummy - Parent Dashboard", "Strummy - Settings Integrations",
      "Strummy - Song Detail", "Strummy - Song Form A", "Strummy - Song Form B", "Strummy - Song Form Mobile",
      "Strummy - Student Dashboard", "Strummy - Student Dashboard Mobile", "Strummy - Student Detail -At Risk-",
      "Strummy - Student Detail -Healthy-", "Strummy - Student Form", "Strummy - Teacher Dashboard",
      "Strummy - Teacher Dashboard Mobile", "Strummy - Teacher Direction A", "Strummy - Teacher Direction B"]
PLAIN = ["Strummy - Empty State", "Strummy - FB Ad Fliers", "Strummy - Landing Page Mobile", "Strummy - Lesson Card",
         "Strummy - Lista na glos", "Strummy - Loading State", "Strummy - Logo & Favicon",
         "Strummy - Logo Final (The Pick)", "Strummy - Na glos 1080x1920", "Strummy - Notifications",
         "Strummy - Settings Branding", "Strummy - Settings Members", "Strummy - Settings", "Strummy - Song List Mobile",
         "Strummy - Song List", "Strummy - Statystyki repertuaru", "Strummy - Tablet Live Lesson"]
DS = ["_adherence.oxlintrc.json", "_ds_bundle.js", "_ds_manifest.json", "readme.md", "styles.css"]
OTHER = """.design-canvas.state.json .thumbnail design-canvas.jsx lesson-card-parts.jsx lesson-card.jsx lesson-say-list.jsx
notifications.jsx parent.jsx settings.jsx shared.jsx sidebar-classic.jsx sidebar-floating.jsx sidebar-rail.jsx states.jsx
strummy-ui.jsx student-detail.jsx support.js tablet.jsx
assets/strummy-favicon-dark.svg assets/strummy-favicon-light.svg assets/strummy-logo-dark.svg assets/strummy-logo-light.svg
assets/strummy-mark-dark.svg assets/strummy-mark-light.svg scraps/hero-check.png scraps/hero-fixed.png scraps/landing-current.png
screens/check.png screens/feedback.jsx screens/history.jsx screens/in-quiz.jsx screens/overview.png screens/quiz-home.jsx
screens/shared.jsx screens/summary.jsx
src/admin-dashboard.jsx src/app.jsx src/assignment-form.jsx src/assignments.jsx src/auth.jsx src/dashboard-shared.jsx
src/data.jsx src/direction-a.jsx src/direction-b.jsx src/form-shared.jsx src/fretboard-explorer.jsx src/fretboard-svg.jsx
src/fretboard-theory.jsx src/ios-frame.jsx src/landing-hero.jsx src/landing-how.jsx src/landing-page.jsx
src/landing-primitives.jsx src/landing-sections.jsx src/lesson-app.jsx src/lesson-data.jsx src/lesson-detail.jsx
src/lesson-form.jsx src/lesson-list.jsx src/lesson-primitives.jsx src/notifications.jsx src/onboarding.jsx src/parent.jsx
src/primitives.jsx src/settings.jsx src/song-detail.jsx src/song-form-a.jsx src/song-form-b.jsx src/song-list-mobile.jsx
src/song-list.jsx src/states.jsx src/student-dashboard.jsx src/student-detail.jsx src/student-form.jsx src/tablet.jsx
src/teacher-dashboard.jsx stats/arrangement.jsx stats/base.jsx stats/context.jsx stats/diff.jsx stats/extras.jsx
stats/overview.jsx stats/progressions.jsx stats/songs.jsx""".split()
CLS = "_ds/classical-203309d0-bcb8-45cb-aae2-25501824b772/"
PROJECTS = {
    "strummy": ("40c432dc-2ce4-454c-9951-85656d2b4cff",
                [f"{b} (Standalone).html" for b in SA] + [f"{b}.html" for b in SA + PLAIN] + OTHER
                + ["Strummy - Podsumowanie lekcji PDF.dc.html", "Strummy - Podsumowanie lekcji PDF v2.dc.html",
                   "uploads/Screenshot 2026-04-23 at 12.42.52.png"] + [CLS + f for f in DS]),
    "strummy-emails": ("8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba",
                       [".thumbnail", "Strummy Email Redesign.dc.html", "github.md", "support.js"] + [CLS + f for f in DS]
                       + [f"emails/v1/{n}.html" for n in "admin-error-alert assignment-overdue-alert lesson-reminder song-mastery-achievement student-welcome weekly-insights".split()]
                       + [f"emails/v2/{n}" for n in "admin-error-alert.html assignment-overdue-alert.html base-template.html helpers-reference.js lesson-reminder.html song-mastery-achievement.html student-welcome.html weekly-insights.html".split()]),
    "song2logic-karta-utworu": ("2cbbef46-44d1-4e86-bec7-9e35b050641b",
                                ".thumbnail;Karta utworu w Strummy.dc.html;Karta utworu.dc.html;Mapa nauki.dc.html;karta-logic.js;karta-model.js;repertoire-data.js;song-ccr-songlab.js;song-data.js;strummy.css;styles.css;support.js".split(";") + [CLS + f for f in DS]),
    "classical-design-system": ("203309d0-bcb8-45cb-aae2-25501824b772",
                                ".thumbnail _adherence.oxlintrc.json _builtin.json _ds_bundle.js _ds_manifest.json assets/photo.jpg components/buttons.html components/cards.html components/dialog.html components/forms.html components/navigation.html components/table.html foundations/color.html foundations/icons.html foundations/image.html foundations/layout.html foundations/type.html readme.md styles.css templates/deck/Deck.dc.html templates/deck/deck-stage.js templates/deck/ds-base.js templates/deck/image-slot.js templates/deck/support.js templates/landing/ds-base.js templates/landing/image-slot.js templates/landing/index.html theme.html theme.json thumbnail.html".split()),
}
manifest = []
for slug, (pid, paths) in PROJECTS.items():
    token = os.environ["TOK_" + slug.replace("-", "_").upper()]
    for p in paths:
        url = f"https://{pid}.claudeusercontent.com/v1/design/projects/{pid}/serve/{urllib.parse.quote(p)}?t={token}&direct=1"
        out = DEST / slug / p
        out.parent.mkdir(parents=True, exist_ok=True)
        try:
            subprocess.run(["curl", "-sf", "--max-time", "120", "-o", str(out), url], check=True)
            body = out.read_bytes()
            manifest.append({"project": slug, "project_id": pid, "path": p, "bytes": len(body), "status": "ok"})
        except Exception as err:
            manifest.append({"project": slug, "project_id": pid, "path": p, "status": f"error {str(err)[:80]}"})
(DEST / "download-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
bad = [m for m in manifest if m["status"] != "ok"]
print(len(manifest), "files,", len(bad), "errors", [b["path"] for b in bad][:10])
