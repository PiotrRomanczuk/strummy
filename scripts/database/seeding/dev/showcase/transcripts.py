"""Lesson recordings (transcripts) in every AI-draft state: ready, applied, failed, none."""

from __future__ import annotations

import json

from cast import SONGS, STUDENTS
from sql import insert, q, uid
from timeline import LESSONS

BODY = """Nauczyciel: Cześć, siadaj. Nastroimy najpierw gitarę — E, A, D, G, H, E. Dobrze.
Uczeń: Ćwiczyłem {a} prawie codziennie, ale refren dalej mi się sypie.
Nauczyciel: Zagraj zwrotkę, ja dołożę metronom na 70. ... Słyszysz? Przy zmianie na C zatrzymujesz prawą rękę.
Uczeń: Bo nie zdążę przełożyć palców.
Nauczyciel: To przygotuj palce wcześniej — na ostatnią ósemkę taktu już puszczasz akord. Jeszcze raz.
Uczeń: O, teraz lepiej.
Nauczyciel: Dużo lepiej. Teraz {b}: zagrajmy intro razem z nagraniem, w zwolnionym tempie.
Uczeń: Mogę na następny raz spróbować coś z polskich piosenek?
Nauczyciel: Jasne, przynieś propozycję. Na tydzień: {a} 10 minut dziennie z metronomem, od 70 do 80 BPM, i nagraj jedno podejście telefonem."""


def _draft(a: str, b: str) -> str:
    def entry(key, role, status):
        return {
            "role": role, "status": status, "heardTitle": SONGS[key][0], "heardArtist": SONGS[key][1],
            "catalogTitle": SONGS[key][0], "confidence": 0.9,
            "match": {"score": 0.95, "title": SONGS[key][0], "author": SONGS[key][1],
                      "songId": f"__SONG_{key}__"},
            "notes": ["Przygotować palce przed zmianą akordu"], "sections": ["zwrotka", "refren"],
            "evidence": "Nauczyciel prosi o zagranie z metronomem na 70",
            "songFacts": {"chords": [], "capoFret": None, "strummingPattern": "D-DU-UDU"},
        }
    draft = {
        "isGuitarLesson": True, "lessonTitle": f"{SONGS[a][0]} z metronomem",
        "songs": [entry(a, "practiced", "remembered"), entry(b, "reviewed", "started")],
        "skills": [{"skillName": "Chord transition speed", "skillId": None, "isFromCatalog": True,
                    "status": "progressing", "confidence": 0.8, "note": "Zmiany szybsze, ale z pauzą",
                    "evidence": "Zatrzymuje prawą rękę przy zmianie na C"}],
        "notes": {"wentWell": ["Zwrotka równo z metronomem po poprawce"],
                  "needsWork": ["Refren: zmiana na C bez zatrzymania"],
                  "technique": ["Puszczać akord na ostatnią ósemkę taktu"],
                  "theory": [], "other": []},
        "assignment": {"title": f"{SONGS[a][0]} — metronom 70→80", "isExplicit": True,
                       "description": "10 minut dziennie z metronomem, nagrać jedno podejście.",
                       "checklist": ["70 BPM bez błędu", "80 BPM bez błędu", "Nagranie telefonem"],
                       "songTitles": [SONGS[a][0]], "submissionType": "audio",
                       "dailyTargetMinutes": 10, "confidence": 0.85,
                       "evidence": "Na tydzień: 10 minut dziennie z metronomem"},
        "questions": ["Czy można spróbować coś z polskich piosenek?"],
        "logistics": ["Kolejna lekcja za tydzień, ta sama godzina"],
        "profileHints": ["Chce grać polskie piosenki"],
        "teacherCommitments": ["Przygotuję listę polskich utworów do wyboru"],
    }
    text = json.dumps(draft, ensure_ascii=False).replace("'", "''")
    for key in (a, b):
        text = text.replace(f'"__SONG_{key}__"',
                            f'"\' || (SELECT id::text FROM _sc_song WHERE k = \'{key}\') || \'"')
    return f"('{text}')::jsonb"


# (student key, week, draft_status, source)
PLAN = [("emma", -1, "ready", "wispr"), ("kuba", -2, "applied", "wispr"),
        ("ola", -1, "failed", "upload"), ("maja", -3, "none", "paste")]


def transcripts_sql() -> list[str]:
    rows = []
    for i, (key, week, status, source) in enumerate(PLAN, start=1):
        lesson = next(l for l in LESSONS if l.student.key == key and l.week == week)
        a, b = (lesson.songs + lesson.songs)[:2] if lesson.songs else (("letitbe", ""),) * 2
        a, b = a[0], b[0]
        has_draft = status in ("ready", "applied")
        rows.append([
            q(uid("transcript", i)), q(uid("lesson", lesson.n)), q(source) + "::transcript_source",
            q(f"showcase-{key}-{week}"), q(BODY.format(a=SONGS[a][0], b=SONGS[b][0])), "'pl'",
            q("Zmiany akordów z metronomem, intro z nagraniem, plan na tydzień.") if has_draft else "NULL",
            _draft(a, b) if has_draft else "NULL", q(status),
            "'openrouter/anthropic/claude-sonnet'" if status != "none" else "NULL",
            q("Model nie odpowiedział w 60 s (timeout). Spróbuj ponownie.") if status == "failed" else "NULL",
            f"(SELECT scheduled_at + interval '2 hours' FROM lessons WHERE id = '{uid('lesson', lesson.n)}')"
            if status != "none" else "NULL",
            f"(SELECT scheduled_at + interval '3 hours' FROM lessons WHERE id = '{uid('lesson', lesson.n)}')"
            if status == "applied" else "NULL",
            f"(SELECT scheduled_at + interval '1 hour' FROM lessons WHERE id = '{uid('lesson', lesson.n)}')",
        ])
    cols = ["id", "lesson_id", "source", "external_id", "body", "language", "summary", "draft",
            "draft_status", "draft_model", "draft_error", "draft_generated_at", "draft_applied_at",
            "created_at"]
    return [insert("lesson_transcripts", cols, rows)]


assert all(any(s.key == k for s in STUDENTS) for k, *_ in PLAN)
