"""Homework in every state, tied to lessons, plus the teacher's template library."""

from __future__ import annotations

import json

from cast import SONGS, STUDENTS, TEACHER, song, student_ref
from people import profile_id
from sql import ago, day, insert, q, uid
from timeline import LESSONS


def _checklist(items: list[str], done: int) -> str:
    rows = [{"id": f"c{i + 1}", "text": t, "done": i < done} for i, t in enumerate(items)]
    return q(json.dumps(rows, ensure_ascii=False)) + "::jsonb"


# (student, song, status, due in days, lesson week, checklist, done, submission, minutes, drill)
PLAN = [
    ("emma", "heaven", "in_progress", 3, -1, ["Zwrotka 70 BPM", "Zwrotka 80 BPM", "Refren z nagraniem"], 1, "audio", 15, None),
    ("emma", "perfect", "not_started", 6, 0, ["Akordy intro", "Bicie 6/8 na jednym akordzie"], 0, "self_report", 10, None),
    ("emma", None, "completed", -5, -2, ["C, G, D, Em — po 4 takty", "Zmiany bez patrzenia"], 2, "self_report", 10,
     ["C-open", "G-open", "D-open", "Em-open"]),
    ("emma", "sweethome", "completed", -16, -4, ["Riff intro", "Cała zwrotka"], 2, "video", 20, None),
    ("emma", "zawsze", "overdue", -3, -2, ["Przejście do refrenu", "Solo — pierwsze 4 takty"], 1, "audio", 15, None),
    ("zuzia", "nazywam", "in_progress", 4, -1, ["Zwrotka z metronomem", "Refren z nagraniem"], 1, "self_report", 15, None),
    ("zuzia", "perfect", "not_started", 7, 0, ["Akordy G, Em, C, D", "Bicie w 6/8"], 0, "self_report", 10, None),
    ("kuba", "kashmir", "in_progress", 2, -1, ["Riff 80%", "Riff 100%", "Bridge"], 2, "video", 30, None),
    ("kuba", "stairway", "not_started", 9, 0, ["Arpeggio intro — pierwsze 8 taktów"], 0, "audio", 20, None),
    ("kuba", "hotelcal", "completed", -20, -6, ["Akordy zwrotki", "Solo — pierwsza fraza"], 2, "video", 30, None),
    ("ola", "perfect", "in_progress", 5, -1, ["Fingerstyle intro", "Zwrotka z basem kciukiem"], 1, "audio", 20, None),
    ("ola", "nazywam", "overdue", -6, -3, ["Zwrotka fingerstyle"], 0, "audio", 15, None),
    ("maja", "hallelujah", "in_progress", 6, -1, ["Arpeggio 6/8", "Zwrotka z wokalem"], 1, "video", 30, None),
    ("maja", "jolka", "completed", -9, -3, ["Solo — transkrypcja ze słuchu"], 1, "note", 45, None),
    ("michal", "freefallin", "overdue", -10, -4, ["Bicie D-DU-UDU", "Zwrotka bez zatrzymań"], 0, "self_report", 10, None),
    ("michal", "sweethome", "cancelled", -2, -2, ["Riff intro"], 0, "self_report", 10, None),
    ("antek", "zawsze", "in_progress", 4, -1, ["Akord C i G", "Zmiana C → G 10 razy"], 1, "self_report", 5,
     ["C-open", "G-open"]),
]


def _lesson_id(student_key: str, week: int) -> str:
    match = [l for l in LESSONS if l.student.key == student_key and l.week == week]
    return q(uid("lesson", match[0].n)) if match else "NULL"


def assignments_sql() -> list[str]:
    rows = []
    for i, (key, sk, status, due, week, items, done, sub, mins, drill) in enumerate(PLAN, start=1):
        s = next(x for x in STUDENTS if x.key == key)
        title = (f"{SONGS[sk][0]} — " + items[0].lower()) if sk else "Akordy otwarte: zmiany na czas"
        rows.append([
            q(uid("assignment", i)), TEACHER, student_ref(s, profile_id), _lesson_id(key, week),
            song(sk) if sk else "NULL", q(title), q("Ćwicz krótko, ale codziennie. " + "; ".join(items) + "."),
            q(status) + "::assignment_status", day(due), _checklist(items, done),
            q(json.dumps({"chord_ids": drill})) + "::jsonb" if drill else "NULL",
            f"jsonb_build_object('score', 18, 'total', 20, 'completed_at', {ago(-due + 1)})" if drill and status == "completed" else "NULL",
            q(mins), q(sub), ago(max(-due + 7, 0)), ago(1 if status == "in_progress" else max(-due + 6, 0)),
        ])
    cols = ["id", "teacher_id", "student_id", "lesson_id", "song_id", "title", "description", "status",
            "due_date", "checklist", "chord_drill", "chord_drill_result", "daily_target_minutes",
            "submission_type", "created_at", "updated_at"]
    return [insert("assignments", cols, rows), _history_sql()]


def _history_sql() -> str:
    rows, n = [], 0
    for i, (_, _, status, due, *_rest) in enumerate(PLAN, start=1):
        n += 1
        rows.append([q(uid("a_history", n)), q(uid("assignment", i)), TEACHER, "'created'", "NULL",
                     q('{"status": "not_started"}') + "::jsonb", ago(-due + 7)])
        if status in ("in_progress", "completed", "overdue", "cancelled"):
            n += 1
            rows.append([q(uid("a_history", n)), q(uid("assignment", i)), TEACHER, "'status_changed'",
                         q('{"status": "not_started"}') + "::jsonb",
                         q(json.dumps({"status": status})) + "::jsonb", ago(max(-due, 1))])
    cols = ["id", "assignment_id", "changed_by", "change_type", "previous_data", "new_data", "changed_at"]
    return insert("assignment_history", cols, rows)


TEMPLATES = [
    ("Nowy utwór — pierwszy tydzień", "Poznaj akordy i formę, bez pośpiechu.",
     ["Wypisz akordy z karty utworu", "Zagraj zwrotkę bez rytmu", "Zagraj z metronomem 60"]),
    ("Utwór z nagraniem", "Utwór znasz — teraz graj z oryginałem.",
     ["Całość w tempie 80%", "Całość w tempie oryginału", "Nagraj jedno podejście"]),
    ("Rozgrzewka 10 minut", "Codziennie przed graniem utworów.",
     ["Pająk 1-2-3-4 na każdej strunie", "Zmiany akordów 2 minuty", "Bicie na jednym akordzie"]),
    ("Barré bez bólu", "Krótko, często, z przerwami.",
     ["F-dur: 5 × chwyt i puść", "Bm: 5 × chwyt i puść", "Zmiana C → F 10 razy"]),
]


def templates_sql() -> list[str]:
    rows = [[q(uid("template", i)), q(t), q(d), TEACHER, _checklist(items, 0), ago(90 - i * 10)]
            for i, (t, d, items) in enumerate(TEMPLATES, start=1)]
    return [insert("assignment_templates", ["id", "title", "description", "teacher_id", "checklist", "created_at"], rows)]
