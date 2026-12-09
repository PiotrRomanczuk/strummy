"""Shadow profiles (students + their parents) and teacher ↔ student links."""

from __future__ import annotations

from cast import STUDENTS, TEACHER, Student
from sql import at, day, insert, q, uid

COLORS = ["#E07A5F", "#3D405B", "#81B29A", "#F2CC8F", "#6D597A", "#457B9D", "#E76F51", "#2A9D8F"]


def profile_id(s: Student) -> str:
    return uid("profile", STUDENTS.index(s) + 1)


def parent_id(s: Student) -> str:
    return uid("profile", 100 + STUDENTS.index(s))


def _email(first: str, last: str) -> str:
    plain = (first + "." + last).lower()
    for a, b in zip("ąćęłńóśźż", "acelnoszz"):
        plain = plain.replace(a, b)
    return f"{plain}@showcase.dev.local"


def _profile_row(pid, first, last, *, student, parent, extra) -> list[str]:
    return [
        q(pid), "NULL", q(_email(first, last)), q(first), q(last), q(f"{first} {last}"),
        # is_development stays false: RLS `hide_demo_profiles` hides development
        # profiles from every ordinary account, the dev teacher included.
        q(student), "false", "false", q(parent), "true", "false", "true", "'pl'",
        *extra,
    ]


COLS = [
    "id", "user_id", "email", "first_name", "last_name", "full_name",
    "is_student", "is_teacher", "is_admin", "is_parent", "is_shadow", "is_development",
    "is_active", "locale", "student_status", "status_changed_at", "skill_level", "instrument",
    "start_date", "avatar_color", "parent_id", "parent_name", "parent_email",
    "lesson_duration_minutes", "lesson_rate", "billing_cycle", "lesson_day_of_week",
    "lesson_time_local", "has_own_instrument", "onboarding_completed", "created_at",
]


def profiles_sql() -> list[str]:
    parents, students = [], []
    for i, s in enumerate(STUDENTS):
        if s.login:
            continue
        none_extra = ["'active'", "now()", "NULL", "NULL", "NULL", "NULL", "NULL", "NULL",
                      "NULL", "NULL", "NULL", "NULL", "NULL", "NULL", "NULL", "true",
                      at(s.weeks[0] - 1)]
        par = None
        if s.parent:
            pf, pl = s.parent
            par = (pf, pl)
            parents.append(_profile_row(parent_id(s), pf, pl, student=False, parent=True,
                                        extra=none_extra))
        weekly = s.weeks[1] > 0
        extra = [
            q(s.status), at(s.weeks[1]) if s.status == "archived" else at(s.weeks[0] - 1),
            q(s.level), "'guitar'", f"({at(s.weeks[0])})::date", q(COLORS[i % len(COLORS)]),
            q(parent_id(s)) + "::uuid" if par else "NULL",
            q(f"{par[0]} {par[1]}") if par else "NULL",
            q(_email(*par)) if par else "NULL",
            q(s.minutes), q(s.rate), "'monthly'" if s.rate >= 150 else "'per_lesson'",
            q(s.weekday + 1) if weekly else "NULL",
            q(f"{s.hour:02d}:{s.minute:02d}") if weekly else "NULL",
            q(s.key != "antek"), "true", at(s.weeks[0] - 1),
        ]
        students.append(_profile_row(profile_id(s), s.first, s.last, student=True, parent=False,
                                     extra=extra))
    return [
        "-- parents first: students point at them",
        insert("profiles", COLS, parents),
        insert("profiles", COLS, students),
    ]


def links_sql() -> list[str]:
    rows = []
    for i, s in enumerate(STUDENTS):
        if s.login:
            continue
        ended = at(s.weeks[1], s.weekday + 1) if s.status == "archived" else "NULL"
        rows.append([q(uid("link", i + 1)), TEACHER, q(profile_id(s)) + "::uuid", "'created'",
                     at(s.weeks[0] - 1), ended])
    return [insert("teacher_student_links",
                   ["id", "teacher_id", "student_id", "source", "created_at", "ended_at"], rows)]


PRIVATE_NOTES = {
    "zuzia": "Mama prosi o raport po każdym miesiącu. Zuzia lubi piosenki z TikToka — warto to wykorzystać.",
    "kuba": "Koncert szkolny 19 grudnia. Ma własny wzmacniacz, gra na Squierze Stratocasterze.",
    "ola": "Woli lekcje online, kamera z boku na prawą rękę. Płaci przelewem na początku miesiąca.",
    "maja": "Celuje w egzamin wstępny na jazz. Ćwiczy 1,5 h dziennie — pilnować przerw na nadgarstek.",
    "michal": "Często w delegacji; ustaliliśmy, że odwołanie do 24 h przed lekcją jest bezpłatne.",
    "filip": "Przerwa na egzaminy ósmoklasisty. Rodzice dadzą znać w styczniu.",
}


def private_notes_sql() -> list[str]:
    rows = [[q(profile_id(s)) + "::uuid", q(PRIVATE_NOTES[s.key]), day(-7)]
            for s in STUDENTS if s.key in PRIVATE_NOTES]
    return [insert("student_private_notes", ["profile_id", "notes", "updated_at"], rows)]
