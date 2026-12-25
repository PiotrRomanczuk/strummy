"""The lesson timeline every other module builds on (pure data, no SQL).

One weekly lesson per student from `weeks[0]` to `weeks[1]`. A song enters on
the lesson its index says (every third lesson a new one) and climbs a status
ladder with each lesson it appears in. Past weeks are COMPLETED (or CANCELLED in
`skipped` weeks); the current week is decided in SQL against now(); later weeks
are SCHEDULED. Michał's lesson last week stays SCHEDULED: the dashboard's
"lessons awaiting confirmation" badge.
"""

from __future__ import annotations

from dataclasses import dataclass

from cast import STUDENTS, Student

LADDER = ["to_learn", "started", "started", "remembered", "remembered", "slow_tempo",
          "with_author", "with_author", "mastered"]
SONG_EVERY = 3            # lessons between two new songs
MAX_PER_LESSON = 3        # the newest songs not yet mastered


@dataclass
class Lesson:
    n: int                # global index → id
    student: Student
    number: int           # lesson number within the student
    week: int
    state: str            # past | cancelled | unconfirmed | now | future
    songs: list[tuple[str, str]]  # (song key, lesson_song status)


def _state(s: Student, week: int) -> str:
    if week in s.skipped:
        return "cancelled"
    if s.key == "michal" and week == -1:
        return "unconfirmed"
    if week < 0:
        return "past"
    return "now" if week == 0 else "future"


def _ladder(held_since_intro: int) -> str:
    return LADDER[min(held_since_intro, len(LADDER) - 1)]


def build() -> list[Lesson]:
    lessons: list[Lesson] = []
    for s in STUDENTS:
        intro: dict[str, int] = {}     # song → held lessons counted since it entered
        held = 0
        for number, week in enumerate(range(s.weeks[0], s.weeks[1] + 1), start=1):
            state = _state(s, week)
            k = min(len(s.songs), held // SONG_EVERY + 1)
            for key in s.songs[:k]:
                intro.setdefault(key, held)
            open_songs = [key for key in s.songs[:k] if _ladder(held - intro[key]) != "mastered"]
            active = open_songs[-MAX_PER_LESSON:]
            if state == "future" and week > 1:
                active = []          # plan only the next lesson's songs
            entries = [(key, _ladder(held - intro[key])) for key in active]
            lessons.append(Lesson(len(lessons) + 1, s, number, week, state, entries))
            if state in ("past", "now"):
                held += 1
    return lessons


LESSONS = build()


def repertoire_status(student: Student) -> dict[str, str]:
    """The status each of a student's songs reached by the last held lesson."""
    status: dict[str, str] = {}
    for lesson in LESSONS:
        if lesson.student is not student or lesson.state not in ("past", "now"):
            continue
        for key, st in lesson.songs:
            status[key] = "remembered" if st == "slow_tempo" else st
        for key in status:          # dropped from lessons = reached "mastered"
            if key not in dict(lesson.songs):
                status[key] = "mastered"
    return status


def held(student: Student) -> list[Lesson]:
    return [l for l in LESSONS if l.student is student and l.state == "past"]
