"""Skills checklist, chord quiz with spaced repetition, fretboard presets, goals."""

from __future__ import annotations

import random

from cast import STUDENT_LOGIN, STUDENTS, TEACHER, student_ref
from people import profile_id
from sql import ago, insert, q, uid

# key → [(skill name from the catalogue, status)]
SKILLS = {
    "emma": [("Tuning the guitar (by ear and with a tuner)", "mastered"),
             ("Open chords (E, A, D, G, C)", "proficient"), ("Chord transition speed", "progressing"),
             ("Steady strumming pattern", "progressing"), ("Playing with a metronome", "progressing"),
             ("First full song completion", "mastered"), ("Barre chord (F major)", "developing"),
             ("Capo usage and transposition", "developing")],
    "zuzia": [("Open chords (E, A, D, G, C)", "progressing"), ("Steady strumming pattern", "developing"),
              ("Tuning the guitar (by ear and with a tuner)", "proficient")],
    "kuba": [("Power chords", "mastered"), ("Palm muting", "proficient"), ("String bending", "progressing"),
             ("Basic pentatonic soloing over a backing track", "progressing"),
             ("Performing in front of an audience or camera", "developing")],
    "ola": [("Fingerpicking pattern basics", "proficient"), ("Travis picking pattern", "progressing"),
            ("Hammer-ons and pull-offs", "proficient"), ("Two-hand finger independence", "developing")],
    "maja": [("Major scale shapes", "mastered"), ("Intro to modes (Dorian, Mixolydian, etc.)", "progressing"),
             ("Vibrato control", "proficient"), ("Economy picking", "developing"),
             ("Learning a song by ear", "proficient")],
    "michal": [("Open chords (E, A, D, G, C)", "progressing"), ("Chord transition speed", "developing")],
    "antek": [("Tuning the guitar (by ear and with a tuner)", "developing")],
}
QUIZ_CHORDS = ["C-open", "G-open", "D-open", "A-open", "E-open", "Am-open", "Em-open", "Dm-open",
               "F-barre", "Bm-barre"]
CONFUSED = {"F-barre": "Dm", "Bm-barre": "D", "Dm-open": "Am"}


def skills_sql() -> list[str]:
    rows, i = [], 0
    for s in STUDENTS:
        for name, status in SKILLS.get(s.key, []):
            i += 1
            rows.append([q(uid("skill", i)), student_ref(s, profile_id),
                         f"(SELECT id FROM skills WHERE name = {q(name)})", q(status),
                         q("Ocena na lekcji") if status != "mastered" else q("Zaliczone na lekcji"),
                         ago(7 * (i % 5) + 2), ago(60)])
    cols = ["id", "student_id", "skill_id", "status", "notes", "last_assessed_at", "created_at"]
    return [insert("student_skills", cols, rows, " ON CONFLICT (student_id, skill_id) DO NOTHING")]


def quiz_sql() -> list[str]:
    """Twelve quiz sessions over five weeks for the student account; accuracy improves."""
    rng = random.Random(42)
    rows, i = [], 0
    for session, days in enumerate([34, 31, 27, 24, 20, 17, 13, 10, 7, 5, 3, 1]):
        for _ in range(10):
            i += 1
            chord = QUIZ_CHORDS[rng.randrange(len(QUIZ_CHORDS))]
            right = chord.split("-")[0]
            ok = rng.random() < 0.55 + session * 0.035 - (0.2 if chord in CONFUSED else 0)
            answer = right if ok else CONFUSED.get(chord, "C" if right != "C" else "G")
            rows.append([q(uid("quiz", i)), STUDENT_LOGIN, q(chord), q(answer), q(ok),
                         q(rng.randint(900, 4200)), f"{ago(days, 19)} + make_interval(secs => {i * 7})"])
    cols = ["id", "student_id", "chord_id", "selected_answer", "is_correct", "response_time_ms", "created_at"]
    srs = []
    for j, chord in enumerate(QUIZ_CHORDS, start=1):
        weak = chord in CONFUSED
        srs.append([q(uid("srs", j)), STUDENT_LOGIN, q(chord), q(1 if weak else 4),
                    q(1.0 if weak else 9.0), q(1.9 if weak else 2.6),
                    ago(-1 if weak else -6), ago(1), ago(34)])
    srs_cols = ["id", "student_id", "chord_id", "repetitions", "interval_days", "ease_factor",
                "next_review_at", "last_reviewed_at", "created_at"]
    return [insert("chord_quiz_attempts", cols, rows),
            insert("chord_srs", srs_cols, srs, " ON CONFLICT (student_id, chord_id) DO NOTHING")]


def presets_sql() -> list[str]:
    rows = [
        [q(uid("preset", 1)), TEACHER, q("Pentatonika e-moll — 1. pozycja"),
         q("?key=E&mode=scale&scale=pentatonic_minor"), ago(40)],
        [q(uid("preset", 2)), TEACHER, q("Gama G-dur na całym gryfie"),
         q("?key=G&mode=scale&scale=major"), ago(25)],
        [q(uid("preset", 3)), STUDENT_LOGIN, q("Moja pentatonika A"),
         q("?key=A&mode=scale&scale=pentatonic_minor"), ago(12)],
    ]
    return [insert("fretboard_presets", ["id", "profile_id", "name", "query", "created_at"], rows)]


def feature_access_sql() -> list[str]:
    rows = [[q(profile_id(s)) + "::uuid", q(f), TEACHER, ago(30)]
            for s in STUDENTS if s.key in ("kuba", "maja") for f in ("song-harmony", "chord-map")]
    return [insert("student_feature_access", ["student_id", "feature_key", "enabled_by", "created_at"], rows)]
