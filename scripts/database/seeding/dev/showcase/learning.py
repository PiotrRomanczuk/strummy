"""Repertoire, its status history, practice sessions and per-part tempo."""

from __future__ import annotations

from cast import STUDENTS, TEACHER, song, student_ref
from lessons import ts
from people import profile_id
from practice import SESSIONS, totals
from sql import ago, day, insert, q, uid
from timeline import LESSONS, repertoire_status

TEACHER_NOTES = {
    "mastered": "Gotowe — wraca do powtórek raz w miesiącu.",
    "with_author": "Gra z nagraniem; dopracować dynamikę w refrenie.",
    "remembered": "Forma z pamięci, zmiany akordów jeszcze do wygładzenia.",
    "started": "Pierwsze takty, akordy zwrotki.",
    "to_learn": "Na następną lekcję.",
}
SELF = {"mastered": 5, "with_author": 4, "remembered": 3, "started": 2, "to_learn": None}


def not_future(expr: str) -> str:
    """A "now" lesson may not have happened yet: never stamp a row after the seed run."""
    return f"LEAST({expr}, now())"


def _intro_and_mastery(student, key):
    first = last_open = None
    for l in LESSONS:
        if l.student is student and key in dict(l.songs) and l.state in ("past", "now"):
            first = first or l
            last_open = l
    return first, last_open


def repertoire_sql() -> list[str]:
    rows, i = [], 0
    for s in STUDENTS:
        for order, (key, status) in enumerate(repertoire_status(s).items()):
            i += 1
            first, last_open = _intro_and_mastery(s, key)
            minutes, count, last = totals(s, key)
            mastered = (not_future(f"{ts(last_open)} + interval '7 days'")
                        if status == "mastered" and last_open else "NULL")
            started = not_future(ts(first)) if first else "now()"
            rows.append([
                q(uid("repertoire", i)), student_ref(s, profile_id), song(key),
                q(status) + "::song_progress_status", started, mastered,
                q(minutes), q(count), ago(last) if last is not None else "NULL",
                q(SELF[status]), q(3 if status != "to_learn" else None),
                q("high" if status in ("started", "remembered") else "normal"),
                q(TEACHER_NOTES[status]), TEACHER, q(order), "true",
                q(key == "jolka"), q("Zagrać na urodzinach taty" if key == "perfect" else None),
                day(21) if key == "perfect" else "NULL",
                q("Kostka cienka, bicie lżej w zwrotce" if key == "letitbe" else None),
                q(2 if key == "riptide" else None), started,
            ])
    cols = ["id", "student_id", "song_id", "current_status", "started_at", "mastered_at",
            "total_practice_minutes", "practice_session_count", "last_practiced_at", "self_rating",
            "difficulty_rating", "priority", "teacher_notes", "assigned_by", "sort_order", "is_active",
            "added_by_student", "goal_text", "due_date", "student_notes", "capo_fret", "created_at"]
    return [insert("student_repertoire", cols, rows)]


def status_history_sql() -> list[str]:
    rows, i = [], 0
    for s in STUDENTS:
        current: dict[str, str] = {}
        for l in (x for x in LESSONS if x.student is s and x.state in ("past", "now")):
            for key, st in l.songs:
                st = "remembered" if st == "slow_tempo" else st
                if current.get(key) != st:
                    i += 1
                    rows.append([q(uid("status", i)), student_ref(s, profile_id), song(key),
                                 q(current.get(key)), q(st), not_future(ts(l)), not_future(ts(l))])
                    current[key] = st
        for key, st in repertoire_status(s).items():
            if st == "mastered" and current.get(key) != "mastered":
                _, last_open = _intro_and_mastery(s, key)
                i += 1
                when = not_future(f"{ts(last_open)} + interval '7 days'")
                rows.append([q(uid("status", i)), student_ref(s, profile_id), song(key),
                             q(current.get(key)), "'mastered'", when, when])
    cols = ["id", "student_id", "song_id", "previous_status", "new_status", "changed_at", "created_at"]
    return [insert("song_status_history", cols, rows)]


def practice_sql() -> list[str]:
    rows = [[q(uid("practice", x.n)), student_ref(x.student, profile_id),
             song(x.song) if x.song else "NULL", q(x.minutes), q(x.bpm), q(x.note),
             ago(x.days_ago, x.hour), ago(x.days_ago, x.hour)] for x in SESSIONS]
    cols = ["id", "student_id", "song_id", "duration_minutes", "bpm_practiced", "notes",
            "created_at", "updated_at"]
    return [insert("practice_sessions", cols, rows)]


PARTS = [("emma", "perfect", ["Intro", "Zwrotka", "Refren"]),
         ("emma", "heaven", ["Zwrotka", "Refren"]),
         ("kuba", "kashmir", ["Riff", "Bridge"]), ("zuzia", "nazywam", ["Zwrotka", "Refren"])]


def part_progress_sql() -> list[str]:
    rows, i = [], 0
    for key, song_key, parts in PARTS:
        s = next(x for x in STUDENTS if x.key == key)
        for p, part in enumerate(parts):
            for step, (tempo, days) in enumerate([(60, 28), (75, 14), (90 - p * 10, 3)]):
                i += 1
                rows.append([q(uid("part", i)), student_ref(s, profile_id), song(song_key),
                             q(part), q(tempo), TEACHER, ago(days, 18)])
    cols = ["id", "student_id", "song_id", "part_label", "tempo_percent", "marked_by", "marked_at"]
    return [insert("student_song_progress", cols, rows)]

