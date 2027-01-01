"""Who is in the showcase studio — fictional people, Polish names.

The teacher is the dev role account `teacher@dev.local`; the student and the
parent a client signs in as are `student@dev.local` and `parent@dev.local`
(already linked by `profiles.parent_id`). None of the three role accounts is
changed: the seed only adds rows that point at them. Everyone else is a shadow
profile (no sign-in, `is_shadow`, `@showcase.dev.local`).

Each student has a story: when they started, their weekly slot, the songs they
work on and how far they got. `weeks` is the range of weekly lessons relative
to the current week (-16 = sixteen weeks ago, 3 = three weeks ahead).
"""

from __future__ import annotations

from dataclasses import dataclass, field

TEACHER = "(SELECT id FROM profiles WHERE email = 'teacher@dev.local')"
STUDENT_LOGIN = "(SELECT id FROM profiles WHERE email = 'student@dev.local')"
PARENT_LOGIN = "(SELECT id FROM profiles WHERE email = 'parent@dev.local')"
ADMIN = "(SELECT id FROM profiles WHERE email = 'admin@dev.local')"


@dataclass
class Student:
    key: str
    first: str
    last: str
    level: str                     # profiles.skill_level
    weekday: int                   # 0 = Monday
    hour: int
    minute: int
    weeks: tuple[int, int]         # first and last weekly lesson (relative weeks)
    songs: list[str]               # song keys, in the order they were introduced
    fmt: str = "in_person"
    minutes: int = 45
    rate: int = 120                # PLN per lesson
    status: str = "active"         # student_status
    parent: tuple[str, str] | None = None
    birth_note: str = ""
    skipped: tuple[int, ...] = ()  # weeks with a cancelled lesson
    login: bool = False            # True = student@dev.local, not a shadow
    tags: list[str] = field(default_factory=list)


STUDENTS = [
    Student("emma", "", "", "beginner", 1, 17, 0, (-16, 4),
            ["letitbe", "zawsze", "sweethome", "perfect", "heaven", "jolka"],
            login=True, skipped=(-9,), tags=["regular"]),
    Student("zuzia", "Zuzanna", "Wójcik", "beginner", 0, 16, 0, (-12, 4),
            ["letitbe", "riptide", "nazywam", "perfect"],
            parent=("Katarzyna", "Wójcik"), birth_note="13 lat, gra na gitarze klasycznej od września."),
    Student("kuba", "Jakub", "Mazur", "intermediate", 2, 18, 0, (-20, 4),
            ["sweetchild", "californication", "comeasyouare", "sultans", "hotelcal", "kashmir", "stairway"],
            minutes=60, rate=150, birth_note="17 lat, gra w szkolnym zespole, przygotowuje się do koncertu."),
    Student("ola", "Aleksandra", "Krawczyk", "intermediate", 3, 19, 0, (-18, 3),
            ["dust", "redemption", "wishyouwere", "hallelujah", "perfect", "nazywam"],
            fmt="video", birth_note="34 lata, fingerstyle, lekcje online po pracy."),
    Student("antek", "Antoni", "Zając", "beginner", 4, 15, 30, (-3, 4),
            ["zawsze", "letitbe"], minutes=30, rate=90,
            parent=("Marta", "Zając"), birth_note="10 lat, dopiero zaczyna — lekcja próbna była 3 tygodnie temu."),
    Student("maja", "Maja", "Pawlak", "advanced", 1, 19, 30, (-22, 4),
            ["stairway", "sultans", "hotelcal", "kashmir", "californication", "wishyouwere", "jolka", "hallelujah"],
            minutes=60, rate=160, birth_note="22 lata, studiuje jazz, pracuje nad solówkami."),
    Student("michal", "Michał", "Jabłoński", "beginner", 3, 17, 30, (-10, 2),
            ["goodriddance", "freefallin", "sweethome"], skipped=(-6, -4, -2),
            birth_note="28 lat, często odwołuje — dużo pracy w delegacjach."),
    Student("filip", "Filip", "Dudek", "intermediate", 2, 16, 0, (-26, -9),
            ["comeasyouare", "beatit", "lonelyday"], status="archived",
            birth_note="15 lat, zrobił przerwę na czas egzaminów; zakończył w październiku."),
    Student("natalia", "Natalia", "Sikora", "beginner", 0, 18, 30, (1, 4),
            [], birth_note="Nowa uczennica, pierwsza lekcja w przyszłym tygodniu."),
]

# Song keys → (title, author) in the dev library. Every one has a song analysis.
SONGS = {
    "wonderwall": ("Wonderwall", "Oasis"),
    "zawsze": ("Zawsze Tam Gdzie Ty", "Lady Pank"),
    "letitbe": ("Let It Be", "The Beatles"),
    "riptide": ("Riptide", "Vance Joy"),
    "heaven": ("Heaven", "Bryan Adams"),
    "jolka": ("Jolka", "Budka Suflera"),
    "nazywam": ("Nazywam sie niebo", "Natalia Przybysz"),
    "perfect": ("Perfect", "Ed Sheeran"),
    "sweetchild": ("Sweet Child O' Mine", "Guns N' Roses"),
    "californication": ("Californication", "Red Hot Chili Peppers"),
    "comeasyouare": ("Come As You Are", "Nirvana"),
    "sultans": ("Sultans of Swing", "Dire Straits"),
    "dust": ("Dust In The Wind", "Kansas"),
    "redemption": ("Redemption Song", "Bob Marley"),
    "wishyouwere": ("Wish You Were Here", "Pink Floyd"),
    "hallelujah": ("Hallelujah", "Leonard Cohen"),
    "stairway": ("Stairway to Heaven", "Led Zeppelin"),
    "hotelcal": ("Hotel California", "Eagles"),
    "kashmir": ("Kashmir", "Led Zeppelin"),
    "freefallin": ("Free Fallin'", "Tom Petty"),
    "goodriddance": ("Good Riddance (Time of Your Life)", "Green Day"),
    "beatit": ("Beat It", "Michael Jackson"),
    "lonelyday": ("Lonely Day", "System Of A Down"),
    "sweethome": ("Sweet Home Alabama", "Lynyrd Skynyrd"),
}


def song(key: str) -> str:
    return f"(SELECT id FROM _sc_song WHERE k = '{key}')"


def student_ref(s: Student, profile_id) -> str:
    return STUDENT_LOGIN if s.login else f"'{profile_id(s)}'::uuid"
