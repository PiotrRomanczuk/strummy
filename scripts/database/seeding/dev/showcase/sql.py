"""Small SQL-emitting helpers shared by the showcase seed modules.

Every row the showcase creates gets a deterministic id under one prefix, so the
cleanup is `DELETE ... WHERE id::text LIKE '5eed5c0e-%'` — no tag text in what a
viewer sees. Times are relative to the week the seed is applied (Europe/Warsaw),
so the committed SQL stays current: re-run it and "next Tuesday" is still next
Tuesday.
"""

from __future__ import annotations

PREFIX = "5eed5c0e"
ID_LIKE = f"{PREFIX}-%"

# Namespaces keep ids of different tables apart (the 4th group of the UUID).
NS = {
    "profile": 1, "lesson": 2, "lesson_song": 3, "assignment": 4, "template": 5,
    "repertoire": 6, "status": 7, "practice": 8, "part": 9, "skill": 10,
    "quiz": 11, "srs": 12, "notification": 13, "purchase": 14, "credit": 15,
    "package": 16, "lead": 17, "post": 18, "hashtag": 19, "sotw": 20,
    "request": 21, "course": 22, "theory": 23, "access": 24, "transcript": 25,
    "history": 26, "task": 27, "link": 28, "preset": 29, "video": 30,
    "ai_conv": 31, "ai_msg": 32, "metric": 33, "a_history": 34,
}


def uid(ns: str, n: int) -> str:
    return f"{PREFIX}-0000-4000-{8000 + NS[ns]:04d}-{n:012d}"


def q(value) -> str:
    """SQL literal: None → NULL, bool, int, otherwise dollar-quoted text."""
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    return f"$q${value}$q$"


def at(week: int, day: int = 0, hour: int = 17, minute: int = 0) -> str:
    """Timestamp `week` weeks from the current Monday (Warsaw), at day/hour."""
    return (
        "((date_trunc('week', now() AT TIME ZONE 'Europe/Warsaw')"
        f" + make_interval(weeks => {week}, days => {day}, hours => {hour}, mins => {minute}))"
        " AT TIME ZONE 'Europe/Warsaw')"
    )


def ago(days: float, hour: int | None = None) -> str:
    """A moment `days` days before now (negative = in the future)."""
    if hour is None:
        return f"(now() - make_interval(secs => {int(days * 86400)}))"
    return (
        "((date_trunc('day', now() AT TIME ZONE 'Europe/Warsaw')"
        f" - make_interval(days => {int(days)}) + make_interval(hours => {hour}))"
        " AT TIME ZONE 'Europe/Warsaw')"
    )


def day(days: int) -> str:
    """A date `days` from today (negative = in the past)."""
    return f"((now() AT TIME ZONE 'Europe/Warsaw')::date + {days})"


def insert(table: str, cols: list[str], rows: list[list[str]], tail: str = "") -> str:
    """One multi-row INSERT; values must already be SQL expressions."""
    if not rows:
        return f"-- {table}: nothing to insert"
    body = ",\n  ".join("(" + ", ".join(r) + ")" for r in rows)
    return f"INSERT INTO {table} ({', '.join(cols)}) VALUES\n  {body}{tail};"
