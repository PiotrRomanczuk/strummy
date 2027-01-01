"""In-app notifications for the three role accounts, read and unread, every kind."""

from __future__ import annotations

from cast import PARENT_LOGIN, STUDENT_LOGIN, TEACHER
from sql import ago, insert, q, uid

# (who, type, title, body, icon, variant, url, label, days ago, read)
ITEMS = [
    (TEACHER, "teacher_daily_summary", "Plan na dziś: 3 lekcje",
     "Zuzanna Wójcik 16:00, Emma 17:00, Maja Pawlak 19:30. Michał nie potwierdził lekcji z zeszłego tygodnia.",
     "📅", "info", "/dashboard/calendar", "Kalendarz", 0.1, False),
    (TEACHER, "assignment_completed", "Emma ukończyła zadanie",
     "„Akordy otwarte: zmiany na czas” — wynik drilla 18/20.", "✅", "success",
     "/dashboard/assignments", "Zobacz", 0.4, False),
    (TEACHER, "assignment_overdue_alert", "2 zadania po terminie",
     "Michał Jabłoński i Aleksandra Krawczyk nie oddali zadań na czas.", "⏰", "warning",
     "/dashboard/assignments", "Zadania", 1, False),
    (TEACHER, "song_mastery_achievement", "Kuba opanował Hotel California",
     "Jakub Mazur oznaczył utwór jako opanowany — 41 sesji ćwiczeń.", "🎸", "success",
     "/dashboard/users", "Profil ucznia", 3, True),
    (TEACHER, "lesson_cancelled", "Michał odwołał lekcję",
     "Lekcja w czwartek 17:30 została odwołana (delegacja).", "❌", "warning",
     "/dashboard/lessons", "Lekcje", 6, True),
    (TEACHER, "weekly_progress_digest", "Podsumowanie tygodnia",
     "8 uczniów, 9 lekcji, 31 sesji ćwiczeń (14 h 20 min). Najwięcej ćwiczyła Maja Pawlak.",
     "📊", "info", "/dashboard", "Pulpit", 4, True),
    (TEACHER, "calendar_conflict_alert", "Konflikt w kalendarzu Google",
     "Wydarzenie „Dentysta” nakłada się na lekcję z Olą w czwartek.", "⚠️", "warning",
     "/dashboard/calendar", "Rozwiąż", 2, False),
    (STUDENT_LOGIN, "lesson_reminder_24h", "Jutro lekcja o 17:00",
     "Przynieś kostkę i kapodaster — gramy Heaven i Perfect.", "🔔", "info",
     "/dashboard/lessons", "Szczegóły", 0.2, False),
    (STUDENT_LOGIN, "assignment_created", "Nowe zadanie: Perfect",
     "Akordy intro i bicie 6/8 — 10 minut dziennie.", "📝", "info",
     "/dashboard/assignments", "Otwórz", 1, False),
    (STUDENT_LOGIN, "lesson_recap", "Podsumowanie lekcji",
     "Świetna praca nad Heaven! Na tydzień: zwrotka z metronomem 70 → 80 BPM.", "🎵", "success",
     "/dashboard/lessons", "Notatki", 5, True),
    (STUDENT_LOGIN, "milestone_reached", "5 dni ćwiczeń z rzędu!",
     "Seria trwa — tak trzymaj.", "🔥", "success", "/dashboard/practice", "Ćwiczenia", 2, True),
    (STUDENT_LOGIN, "song_mastery_achievement", "Opanowany: Zawsze Tam Gdzie Ty",
     "Kolejny utwór w Twoim repertuarze.", "🏆", "success", "/dashboard/repertoire", "Repertuar", 12, True),
    (STUDENT_LOGIN, "assignment_due_reminder", "Termin zadania mija za 3 dni",
     "Heaven — zwrotka 70 BPM.", "⏳", "warning", "/dashboard/assignments", "Zadanie", 0.5, False),
    (PARENT_LOGIN, "lesson_recap", "Lekcja dziecka: podsumowanie",
     "Emma pracowała nad Heaven i Perfect. Postęp w płynności zmian akordów.", "🎵", "info",
     "/dashboard", "Zobacz", 5, False),
    (PARENT_LOGIN, "lesson_rescheduled", "Lekcja przeniesiona",
     "Lekcja z 4 listopada przeniesiona na środę 17:00.", "🔄", "info", "/dashboard", "Szczegóły", 30, True),
    (PARENT_LOGIN, "weekly_progress_digest", "Tydzień Emmy",
     "5 dni ćwiczeń, 85 minut, 1 zadanie ukończone.", "📊", "success", "/dashboard", "Pulpit", 3, True),
]


def notifications_sql() -> list[str]:
    rows = [[q(uid("notification", i)), who, q(t) + "::notification_type", q(title), q(body), q(icon),
             q(variant), q(read), ago(days - 0.05) if read else "NULL", q(url), q(label),
             q(8 if variant == "warning" else 5), ago(days), f"{ago(days)} + interval '30 days'"]
            for i, (who, t, title, body, icon, variant, url, label, days, read) in enumerate(ITEMS, start=1)]
    cols = ["id", "profile_id", "notification_type", "title", "body", "icon", "variant", "is_read",
            "read_at", "action_url", "action_label", "priority", "created_at", "expires_at"]
    return [insert("in_app_notifications", cols, rows)]
