"""Lessons, their songs, history and recording transcripts."""

from __future__ import annotations

from cast import STUDENT_LOGIN, TEACHER, song, student_ref
from notes import lesson_title, note, summary
from people import profile_id
from sql import ID_LIKE, at, insert, q, uid
from timeline import LESSONS, Lesson

STATUS = {"past": "'COMPLETED'", "cancelled": "'CANCELLED'", "unconfirmed": "'SCHEDULED'",
          "future": "'SCHEDULED'"}


def ts(l: Lesson) -> str:
    s = l.student
    return at(l.week, s.weekday, s.hour, s.minute)


def _held_now(l: Lesson) -> str:
    return f"({ts(l)} + make_interval(mins => {l.student.minutes}) < now())"


def _status(l: Lesson) -> str:
    if l.state == "now":
        return f"(CASE WHEN {_held_now(l)} THEN 'COMPLETED' ELSE 'SCHEDULED' END)::lesson_status"
    return STATUS[l.state] + "::lesson_status"


def _notes(l: Lesson) -> str:
    if l.state == "cancelled":
        return q("Odwołana przez ucznia dzień wcześniej — bez opłaty.")
    if l.state == "past":
        return q(note(l.n, l.songs))
    if l.state == "now":
        return f"(CASE WHEN {_held_now(l)} THEN {q(note(l.n, l.songs))} END)"
    return "NULL"


def _number(l: Lesson) -> str:
    if not l.student.login:
        return str(l.number)
    return (f"((SELECT coalesce(max(lesson_teacher_number), 0) FROM lessons WHERE teacher_id = "
            f"{TEACHER} AND student_id = {STUDENT_LOGIN} AND id::text NOT LIKE '{ID_LIKE}') + {l.number})")


def lessons_sql() -> list[str]:
    rows = []
    for l in LESSONS:
        s = l.student
        last_two = l.state == "past" and l.week >= -2
        rows.append([
            q(uid("lesson", l.n)), TEACHER, student_ref(s, profile_id), ts(l),
            q(lesson_title(l.number, l.songs)), _notes(l), _status(l), _number(l),
            q(s.minutes), q(s.fmt),
            q(summary(s.first, l.songs)) if last_two else "NULL",
            f"{ts(l)} + interval '2 hours'" if last_two else "NULL",
            f"{ts(l)} + interval '3 hours'" if last_two and l.week == -2 else "NULL",
            f"{ts(l)} - interval '6 days'", f"{ts(l)} - interval '6 days'",
        ])
    cols = ["id", "teacher_id", "student_id", "scheduled_at", "title", "notes", "status",
            "lesson_teacher_number", "duration_minutes", "format", "summary",
            "summary_generated_at", "summary_sent_at", "created_at", "updated_at"]
    return [insert("lessons", cols, rows)]


def lesson_songs_sql() -> list[str]:
    rows, i = [], 0
    for l in LESSONS:
        for key, status in l.songs:
            i += 1
            rows.append([q(uid("lesson_song", i)), q(uid("lesson", l.n)), song(key),
                         q(status) + "::lesson_song_status", f"{ts(l)} - interval '1 day'"])
    return [insert("lesson_songs", ["id", "lesson_id", "song_id", "status", "created_at"], rows)]


def history_sql() -> list[str]:
    """A visible timeline: created → (rescheduled) → completed / cancelled."""
    rows, i = [], 0
    for l in LESSONS:
        if l.state not in ("past", "cancelled") or l.week < -4:
            continue
        i += 1
        rows.append([q(uid("history", i)), q(uid("lesson", l.n)), TEACHER, "'created'",
                     "NULL", "'{\"status\": \"SCHEDULED\"}'::jsonb", f"{ts(l)} - interval '6 days'"])
        i += 1
        final = "cancelled" if l.state == "cancelled" else "completed"
        new = '{"status": "CANCELLED"}' if final == "cancelled" else '{"status": "COMPLETED"}'
        rows.append([q(uid("history", i)), q(uid("lesson", l.n)), TEACHER, q(final),
                     "'{\"status\": \"SCHEDULED\"}'::jsonb", q(new) + "::jsonb",
                     f"{ts(l)} + interval '1 hour'"])
    cols = ["id", "lesson_id", "changed_by", "change_type", "previous_data", "new_data", "changed_at"]
    return [insert("lesson_history", cols, rows)]


# One-off lessons on the day the seed runs, so "today's schedule" is never empty.
TODAY = [("kuba", 11, 0, "Próba przed koncertem szkolnym", 60),
         ("michal", 14, 0, "Odrobienie odwołanej lekcji", 45),
         ("zuzia", 16, 30, "Lekcja dodatkowa: kolędy na gitarze", 30)]


def today_sql() -> list[str]:
    from cast import STUDENTS
    from sql import ago
    rows = []
    for i, (key, hour, minute, title, mins) in enumerate(TODAY, start=1):
        s = next(x for x in STUDENTS if x.key == key)
        when = f"({ago(0, hour)} + make_interval(mins => {minute}))"
        done = f"({when} + make_interval(mins => {mins}) < now())"
        rows.append([q(uid("lesson", 900 + i)), TEACHER, student_ref(s, profile_id), when, q(title),
                     f"(CASE WHEN {done} THEN {q(note(900 + i, []))} END)",
                     f"(CASE WHEN {done} THEN 'COMPLETED' ELSE 'SCHEDULED' END)::lesson_status",
                     q(mins), q("in_person"), f"{when} - interval '3 days'"])
    cols = ["id", "teacher_id", "student_id", "scheduled_at", "title", "notes", "status",
            "duration_minutes", "format", "created_at"]
    return [insert("lessons", cols, rows)]
