"""Practice logs, computed in Python so repertoire totals can be summed from them.

Each student has a habit: how many days a week they practise and when they
stopped. That spreads the teacher's "needs attention" card over all tiers:
on track (< 7 days), watch (7–13) and at risk (14+ or never).
"""

from __future__ import annotations

import random
from dataclasses import dataclass

from cast import STUDENTS, Student
from timeline import repertoire_status

# key → (days per week, days of history, days since the last session)
HABIT = {
    "emma": (5, 75, 1), "zuzia": (4, 70, 1), "kuba": (6, 90, 1), "ola": (3, 80, 9),
    "antek": (3, 18, 3), "maja": (7, 100, 1), "michal": (2, 60, 17), "filip": (4, 150, 70),
}
NOTES = ["Zmiany akordów z metronomem", "Refren kilka razy pod rząd", "Całość z nagraniem",
         "Rozgrzewka + bicie", None, None, "Intro wolniej, potem w tempie", None]


@dataclass
class Session:
    n: int
    student: Student
    song: str | None
    days_ago: int
    hour: int
    minutes: int
    bpm: int | None
    note: str | None


def build() -> list[Session]:
    rng = random.Random(20261205)
    out: list[Session] = []
    for s in STUDENTS:
        if s.key not in HABIT:
            continue
        per_week, history, last = HABIT[s.key]
        songs = [k for k, st in repertoire_status(s).items() if st != "to_learn"] or s.songs[:1]
        for d in range(last, history):
            if d != last and rng.random() > per_week / 7:
                continue
            song = None if rng.random() < 0.15 else songs[rng.randrange(len(songs))]
            out.append(Session(len(out) + 1, s, song, d, rng.choice([7, 16, 18, 19, 20, 21]),
                               rng.choice([10, 15, 15, 20, 25, 30, 45]),
                               rng.choice([None, 60, 70, 80, 90]) if song else None,
                               NOTES[rng.randrange(len(NOTES))]))
    return out


SESSIONS = build()


def totals(student: Student, song: str) -> tuple[int, int, int | None]:
    """(minutes, sessions, days since last) for one repertoire row."""
    rows = [x for x in SESSIONS if x.student is student and x.song == song]
    if not rows:
        return 0, 0, None
    return sum(x.minutes for x in rows), len(rows), min(x.days_ago for x in rows)
