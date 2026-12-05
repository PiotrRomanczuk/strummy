"""Price list, package sales with inFakt invoices, and the lesson ledger.

Billing starts 16 weeks ago. Every lesson held since then is a -1 ledger row,
every paid package a +N row, so balances come out as the stories need: Emma is
about to run out (parent pays the next package), Michał is in arrears with an
overdue invoice, Ola got a lesson back as a manual correction, Filip was
refunded when he paused.
"""

from __future__ import annotations

from cast import PARENT_LOGIN, STUDENTS, TEACHER, student_ref
from people import parent_id, profile_id
from sql import ago, at, day, insert, q, uid
from timeline import LESSONS

START_WEEK = -16
PACKAGES = [  # (n, name, lessons, price PLN, active)
    (1, "Lekcja pojedyncza (45 min)", 1, 130, True),
    (2, "Pakiet 4 lekcji (45 min)", 4, 460, True),
    (3, "Pakiet 8 lekcji (45 min)", 8, 880, True),
    (4, "Pakiet 4 lekcji (60 min)", 4, 580, True),
    (5, "Pakiet wakacyjny 6 lekcji", 6, 600, False),
]
# (student, package n, weeks ago bought, status, method, invoice_status, payer: None|'parent')
SALES = [
    ("emma", 3, 16, "paid", "infakt", "issued", "parent"),
    ("emma", 3, 8, "paid", "infakt", "issued", "parent"),
    ("emma", 2, 0, "pending", "infakt", "issued", "parent"),
    ("zuzia", 2, 12, "paid", "transfer", "skipped", "parent"),
    ("zuzia", 3, 7, "paid", "transfer", "skipped", "parent"),
    ("zuzia", 1, 1, "paid", "cash", "skipped", "parent"),
    ("kuba", 4, 16, "paid", "infakt", "issued", None),
    ("kuba", 4, 12, "paid", "infakt", "issued", None),
    ("kuba", 4, 8, "paid", "infakt", "issued", None),
    ("kuba", 4, 4, "paid", "infakt", "issued", None),
    ("kuba", 4, 0, "paid", "infakt", "issued", None),
    ("ola", 3, 15, "paid", "transfer", "skipped", None),
    ("ola", 3, 7, "paid", "transfer", "skipped", None),
    ("maja", 4, 18, "paid", "infakt", "issued", None),
    ("maja", 4, 14, "paid", "infakt", "issued", None),
    ("maja", 4, 11, "paid", "infakt", "issued", None),
    ("maja", 4, 7, "paid", "cash", "skipped", None),
    ("maja", 4, 3, "pending", "infakt", "failed", None),
    ("michal", 2, 10, "paid", "transfer", "skipped", None),
    ("michal", 2, 3, "pending", "infakt", "issued", None),
    ("antek", 1, 3, "paid", "cash", "skipped", "parent"),
    ("antek", 2, 2, "cancelled", None, "skipped", "parent"),
    ("antek", 2, 1, "paid", "transfer", "skipped", "parent"),
    ("filip", 3, 16, "paid", "infakt", "issued", None),
    ("filip", 2, 12, "paid", "infakt", "issued", None),
]


def _student(key):
    return next(s for s in STUDENTS if s.key == key)


def settings_sql() -> list[str]:
    return [
        f"INSERT INTO billing_settings (teacher_id, billing_start_on, payment_term_days) VALUES "
        f"({TEACHER}, ({at(START_WEEK)})::date, 7) ON CONFLICT (teacher_id) DO NOTHING;",
        insert("lesson_packages", ["id", "teacher_id", "name", "lesson_count", "price_cents", "is_active", "created_at"],
               [[q(uid("package", n)), TEACHER, q(name), q(c), q(p * 100), q(a), at(START_WEEK - 1)]
                for n, name, c, p, a in PACKAGES]),
    ]


def _payer(s, payer):
    if payer != "parent":
        return "NULL"
    return PARENT_LOGIN if s.login else q(parent_id(s)) + "::uuid"


def purchases_sql() -> list[str]:
    rows = []
    for i, (key, pkg, weeks, status, method, inv, payer) in enumerate(SALES, start=1):
        s, (_, name, count, price, _) = _student(key), PACKAGES[pkg - 1]
        bought = at(-weeks, 0, 10)
        overdue = key == "michal" and status == "pending"
        rows.append([
            q(uid("purchase", i)), TEACHER, student_ref(s, profile_id), _payer(s, payer), q(uid("package", pkg)),
            q(name), q(count), q(price * 100), q(status), q(method),
            day(-weeks * 7 + 7) if not overdue else day(-14),
            f"{bought} + interval '2 days'" if status == "paid" else "NULL",
            q(inv), q(f"showcase-inv-{i}") if inv == "issued" else "NULL",
            q(f"FV {i}/{(i % 4) + 8}/2026") if inv == "issued" else "NULL",
            q(f"https://example.invalid/infakt/pay/showcase-{i}") if inv == "issued" and status == "pending" else "NULL",
            q("inFakt: brak NIP lub adresu nabywcy — uzupełnij dane płatnika.") if inv == "failed" else "NULL",
            TEACHER, bought, bought,
        ])
    cols = ["id", "teacher_id", "student_id", "payer_id", "package_id", "description", "lesson_count",
            "amount_cents", "status", "payment_method", "due_on", "paid_at", "invoice_status",
            "infakt_invoice_id", "invoice_number", "payment_url", "invoice_error", "created_by",
            "created_at", "updated_at"]
    return [insert("package_purchases", cols, rows)]


def ledger_rows() -> list[tuple]:
    """(student, delta, reason, purchase n | None, lesson n | None, note, when SQL)."""
    out = []
    for i, (key, pkg, weeks, status, *_r) in enumerate(SALES, start=1):
        if status == "paid":
            out.append((_student(key), PACKAGES[pkg - 1][2], "purchase", i, None, None,
                        f"{at(-weeks, 0, 10)} + interval '2 days'"))
    for l in LESSONS:
        if l.state == "past" and l.week >= START_WEEK and l.student.key != "natalia":
            out.append((l.student, -1, "lesson", None, l.n, None,
                        f"{at(l.week, l.student.weekday, l.student.hour + 1)}"))
    out.append((_student("ola"), 1, "manual", None, None, "Lekcja odrobiona gratis po awarii internetu", ago(20)))
    out.append((_student("filip"), -4, "refund", None, None, "Zwrot za 4 niewykorzystane lekcje (przerwa)", ago(60)))
    return out


def ledger_sql() -> list[str]:
    rows = [[q(uid("credit", i)), TEACHER, student_ref(s, profile_id), q(d), q(r),
             q(uid("purchase", p)) if p else "NULL", q(uid("lesson", ln)) if ln else "NULL",
             q(note), TEACHER, when]
            for i, (s, d, r, p, ln, note, when) in enumerate(ledger_rows(), start=1)]
    cols = ["id", "teacher_id", "student_id", "delta", "reason", "purchase_id", "lesson_id", "note",
            "created_by", "created_at"]
    return [insert("lesson_credit_entries", cols, rows)]


def balances() -> dict[str, int]:
    out: dict[str, int] = {}
    for s, d, *_ in ledger_rows():
        out[s.key] = out.get(s.key, 0) + d
    return out
