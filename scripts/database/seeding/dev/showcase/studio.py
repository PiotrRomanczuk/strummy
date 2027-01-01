"""Song of the week, song requests, leads, theory course and the teacher's task list."""

from __future__ import annotations

from cast import STUDENT_LOGIN, STUDENTS, TEACHER, song
from people import profile_id
from sql import ID_LIKE, ago, at, day, insert, q, uid


def song_of_week_sql() -> list[str]:
    return [
        "-- one active row per category; the app deactivates the old one the same way",
        f"UPDATE song_of_the_week SET is_active = false WHERE is_active AND category = 'student' "
        f"AND id::text NOT LIKE '{ID_LIKE}';",
        insert("song_of_the_week",
               ["id", "song_id", "selected_by", "teacher_message", "active_from", "active_until",
                "is_active", "category", "created_at"],
               [[q(uid("sotw", 1)), song("zawsze"), TEACHER,
                 q("Polska klasyka na grudzień: 4 akordy, wpada w ucho. Kto zagra refren na lekcji, dostaje naklejkę!"),
                 f"({at(0)})::date", f"({at(1)})::date - 1", "true", "'student'", at(0)]]),
    ]


REQUESTS = [  # (student key|login, title, artist, status, note, review)
    ("emma", "Dni, których nie znamy", "Marek Grechuta", "pending", "Tata to ciągle śpiewa :)", None),
    ("emma", "Perfect", "Ed Sheeran", "approved", "Na urodziny taty", "Super wybór — zaczynamy w przyszłym tygodniu."),
    ("zuzia", "Snowman", "Sia", "pending", "Na święta!", None),
    ("kuba", "Smells Like Teen Spirit", "Nirvana", "rejected", "Na koncert",
     "Za mało czasu przed koncertem — wróćmy do tego w styczniu."),
    ("ola", "Blackbird", "The Beatles", "pending", "Fingerstyle, wersja Paula", None),
]


def requests_sql() -> list[str]:
    rows = []
    for i, (key, title, artist, status, note, review) in enumerate(REQUESTS, start=1):
        s = next(x for x in STUDENTS if x.key == key)
        sid = STUDENT_LOGIN if s.login else q(profile_id(s)) + "::uuid"
        approved = status == "approved"
        rows.append([q(uid("request", i)), sid, q(title), q(artist), q(note), q(status),
                     TEACHER if review else "NULL", q(review), song("perfect") if approved else "NULL",
                     ago(20 - i * 3)])
    cols = ["id", "student_id", "title", "artist", "notes", "status", "reviewed_by", "review_notes",
            "song_id", "created_at"]
    return [insert("song_requests", cols, rows)]


LEADS = [
    ("Paweł Lis", "Szkoła muzyczna, 3 nauczycieli", "21–50", "Rodzice nie wiedzą, co dziecko ćwiczy", "new"),
    ("Karolina Wrona", "Lekcje prywatne w domu", "6–10", "Gubię notatki z lekcji w zeszytach", "contacted"),
    ("Tomasz Bielecki", "Online, uczniowie z całej Polski", "11–20", "Rozliczanie pakietów w Excelu", "converted"),
    ("Agnieszka Sowa", "Dom kultury", "21–50", "Za drogie narzędzia dla instytucji", "declined"),
    ("Bartek Kruk", "Gitara + ukulele dla dzieci", "1–5", "Przypomnienia o lekcjach", "new"),
]


def leads_sql() -> list[str]:
    rows = [[q(uid("lead", i)), q(n), q(n.lower().replace(" ", ".").replace("ł", "l").replace("ę", "e")
             + "@example.invalid"), q(ctx), q(cnt), q(pain), "true", "'for-teachers'", "'pl'", q(st),
             q("Umówione demo na czwartek") if st == "contacted" else "NULL", ago(i * 4)]
            for i, (n, ctx, cnt, pain, st) in enumerate(LEADS, start=1)]
    cols = ["id", "full_name", "email", "teaching_context", "student_count", "biggest_pain",
            "wants_contact", "source", "locale", "status", "admin_notes", "created_at"]
    return [insert("teacher_leads", cols, rows)]


THEORY = [
    ("Jak czytać tabulaturę", "Sześć linii to sześć strun — od najcieńszej na górze. Cyfra mówi, który próg docisnąć.",
     "## Linie i cyfry\n\nTabulatura ma **6 linii** — każda to jedna struna. Górna linia to najcieńsza struna (e).\n\n"
     "```\ne|---0---\nB|---1---\nG|---0---\nD|---2---\nA|---3---\nE|-------\n```\n\nTo akord **C-dur**."),
    ("Akordy otwarte i ich rodziny", "C, G, D, A, E — z nich zbudujesz setki piosenek.",
     "## Pięć kształtów\n\nAkordy **C, A, G, E, D** to fundament (system CAGED).\n\n"
     "- Tonacja G: G, C, D, Em\n- Tonacja C: C, F, G, Am\n\nSpróbuj zagrać *Zawsze Tam Gdzie Ty* tylko na C, G, Am, F."),
    ("Rytm i metrum", "Ósemki, bicie D-DU-UDU i dlaczego liczymy „raz i dwa i”.",
     "## Liczymy na głos\n\n**Raz** i **dwa** i **trzy** i **cztery** i — ruch w dół na cyfrach, w górę na „i”."),
]


def theory_sql() -> list[str]:
    course = [[q(uid("course", 1)), q("Teoria dla gitarzysty — start"),
               q("Krótkie lekcje do przeczytania między zajęciami."), "'beginner'::theoretical_course_level",
               TEACHER, "true", ago(60), "1", ago(62)]]
    lessons = [[q(uid("theory", i)), q(uid("course", 1)), q(t), q(body), q(ex), "true", ago(60 - i), q(i), ago(61)]
               for i, (t, ex, body) in enumerate(THEORY, start=1)]
    access = [[q(uid("access", 1)), q(uid("course", 1)), STUDENT_LOGIN, TEACHER, ago(50)]] + [
        [q(uid("access", i + 2)), q(uid("course", 1)), q(profile_id(s)) + "::uuid", TEACHER, ago(40)]
        for i, s in enumerate(STUDENTS) if s.key in ("zuzia", "antek")]
    return [
        insert("theoretical_courses", ["id", "title", "description", "level", "created_by", "is_published",
                                       "published_at", "sort_order", "created_at"], course),
        insert("theoretical_lessons", ["id", "course_id", "title", "content", "excerpt", "is_published",
                                       "published_at", "sort_order", "created_at"], lessons),
        insert("theoretical_course_access", ["id", "course_id", "profile_id", "granted_by", "granted_at"], access),
    ]


TASKS = [("Wysłać Kubie podkład do Kashmir", "HIGH", "OPEN", 1),
         ("Zamówić struny 10-46 (3 komplety)", "MEDIUM", "IN_PROGRESS", 3),
         ("Przygotować listę polskich piosenek dla Emmy", "MEDIUM", "OPEN", 5),
         ("Faktura dla Mai — uzupełnić NIP", "URGENT", "BLOCKED", -1),
         ("Koncert uczniów — zarezerwować salę", "LOW", "COMPLETED", -10)]


def tasks_sql() -> list[str]:
    rows = [[q(uid("task", i)), TEACHER, q(t), q(p) + "::task_priority", q(st) + "::task_status",
             f"({day(d)})::timestamptz", ago(14 - i)] for i, (t, p, st, d) in enumerate(TASKS, start=1)]
    return [insert("task_management", ["id", "profile_id", "title", "priority", "status", "due_date",
                                       "created_at"], rows)]


