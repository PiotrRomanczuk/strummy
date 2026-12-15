"""Polish lesson-note text, picked deterministically from small phrase banks."""

from __future__ import annotations

from cast import SONGS

FOCUS = {
    "to_learn": "pierwsze przejście przez akordy zwrotki, bez rytmu",
    "started": "zmiany akordów w zwrotce na metronomie 60 BPM",
    "remembered": "cała forma z pamięci, refren jeszcze z kartką",
    "slow_tempo": "całość w zwolnionym tempie (70%), równe ósemki",
    "with_author": "granie z oryginalnym nagraniem od początku do końca",
    "mastered": "zagrane w całości z nagraniem — utwór gotowy do repertuaru",
}
GOOD = [
    "Przejście G → Cadd9 czyste, bez zatrzymywania prawej ręki.",
    "Rytm w refrenie stabilny, akcenty na 2 i 4.",
    "Palce lewej ręki ustawiają się już przed zmianą akordu.",
    "Pierwszy raz całość bez patrzenia na gryf.",
    "Tłumienie strun dłonią w zwrotce — dużo lepiej niż tydzień temu.",
    "Barré F trzyma czysto przez dwa takty.",
]
WATCH = [
    "Kciuk lewej ręki ucieka nad gryf przy barré — wraca ból nadgarstka.",
    "Przyspiesza w refrenie; ćwiczyć z metronomem.",
    "Struna G brzęczy w akordzie D — dociskać trzecim palcem.",
    "Za mocny chwyt kostki, ruch z nadgarstka zamiast z łokcia.",
    "Zatrzymuje rytm przy każdej zmianie akordu.",
]
HOMEWORK = [
    "10 minut dziennie zmian akordów bez grania, tylko chwyty.",
    "Nagrać jedno przejście refrenu telefonem i odsłuchać.",
    "Metronom: zacząć od 60, co dwa dni +5 BPM.",
    "Zagrać całość raz dziennie z nagraniem, bez zatrzymywania.",
    "Powtórzyć bicie D-DU-UDU na jednym akordzie przez 3 minuty.",
]


def title(name: str) -> str:
    return SONGS[name][0]


def note(n: int, songs: list[tuple[str, str]]) -> str:
    lines = ["## Co ćwiczyliśmy"]
    for key, status in songs:
        lines.append(f"- {title(key)} ({SONGS[key][1]}) — {FOCUS[status]}")
    if not songs:
        lines.append("- Rozgrzewka, technika prawej ręki, akordy otwarte")
    lines += ["", "## Co poszło dobrze", f"- {GOOD[n % len(GOOD)]}",
              "", "## Na co uważać", f"- {WATCH[n % len(WATCH)]}",
              "", "## Na następny tydzień", f"- {HOMEWORK[n % len(HOMEWORK)]}"]
    return "\n".join(lines)


def lesson_title(number: int, songs: list[tuple[str, str]]) -> str:
    if number == 1:
        return "Lekcja próbna — poznajemy się"
    if not songs:
        return "Lekcja gitary"
    return " i ".join(title(k) for k, _ in songs)


def summary(student_first: str, songs: list[tuple[str, str]]) -> str:
    names = ", ".join(title(k) for k, _ in songs) or "technika"
    who = student_first or "Uczeń"
    return (f"{who} pracował(a) dziś nad: {names}. Widać postęp w płynności zmian akordów. "
            "Do następnej lekcji: krótko, ale codziennie — 15 minut z metronomem.")
