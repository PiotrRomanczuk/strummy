_2026-12-06_

## Cel
Jeden spis wszystkich designów UI Strummy z Claude Design i ich powiązań z Funkcjami, żeby było widać, która funkcja ma przygotowany UI i czy jest wdrożony.

## Kontekst
Pobrane 2026-12-06 w całości (251 plików, 68 MB) z 4 projektów Claude Design: Strummy, Email redesign, song2logic — Karta utworu, Classical (system wizualny). Kopia: ten katalog (`design-mockups/claude-design-2026-12-06/`, jeden podkatalog na projekt), pełne dane: `catalog.json`, `review.json`, lista pobranych plików: `download-manifest.json`. **Poza repo:** `strummy/Strummy - Podsumowanie lekcji PDF v2.dc.html` zawiera fragmenty tabulatur z prywatnej biblioteki Guitar Pro, więc leży tylko w Claude Design i w lokalnej kopii. Numery `#…` w kolumnie „Funkcje z linkiem” to zadania OpenProject, nie issues GitHuba. Poprzedni spis: `design-mockups/STATUS.md` (2026-10-10, 38 eksportów). Serwer MCP Claude Design działa do 2026-12-14.

**68 designów:** wdrożone wg designu 43, częściowo 10, niewdrożone 9, nie dotyczy 6.
**54 Funkcji** dostało pole „Link designu” i komentarz ze stanem (pewne dopasowania: wysoka pewność albo średnia z tą samą trasą). Funkcja nie ma pola „Design” ze stanem — stan jest w komentarzu.

## Katalog
| Design | Rodzaj | Trasa | Stan | Funkcje z linkiem |
|---|---|---|---|---|
| [Classical design system](https://claude.ai/design/p/203309d0-bcb8-45cb-aae2-25501824b772?file=%28ca%C5%82y+projekt%3A+styles.css%2C+foundations%2F%2C+components%2F%2C+templates%2F%29) | design system | — | częściowo | — |
| [Karta utworu: wzorzec z tabu Guitar Pro](https://claude.ai/design/p/2cbbef46-44d1-4e86-bec7-9e35b050641b?file=Karta+utworu.dc.html) | exploration | /dashboard/songs/[id]/card | częściowo | — |
| [Mapa nauki ("Co dalej?")](https://claude.ai/design/p/2cbbef46-44d1-4e86-bec7-9e35b050641b?file=Mapa+nauki.dc.html) | screen | /dashboard/chord-map | częściowo | #1701, #1981, #1983 |
| [Karta utworu w Strummy](https://claude.ai/design/p/2cbbef46-44d1-4e86-bec7-9e35b050641b?file=Karta+utworu+w+Strummy.dc.html) | screen | /dashboard/songs/[id]/card | wdrożony wg designu | #1586, #1587 |
| [Auth: link wysłany (magic link)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Auth+Magic+Link+Sent.html) | screen | /forgot-password | częściowo | #1754 |
| [Lista utworów (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Song+List+Mobile.html) | mobile screen | /dashboard/songs | częściowo | #1579 |
| [Pulpit nauczyciela: ładowanie (szkielet)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Loading+State.html) | component | /dashboard | częściowo | — |
| [Quiz akordów (5 ekranów)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Chord+Quiz+Design.html) | screen | /dashboard/skills, /dashboard/skills/chord-quiz, /dashboard/skills/history | częściowo | #1691, #1693, #1694 |
| [Strona główna (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Landing+Page+Mobile.html) | mobile screen | / | częściowo | #1871 |
| [Ustawienia (Billing, Members, Branding, Integrations, Profile, Notifications, Security)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Settings.html) | screen | /dashboard/settings, /dashboard/settings/notifications | częściowo | #1776, #1813 |
| [Ustawienia: Integracje](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Settings+Integrations.html) | screen | /dashboard/settings | częściowo | #1800 |
| [Formularz utworu (wariant B "Manuscript")](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Song+Form+B.html) | exploration | — | nie dotyczy | — |
| [Logo i favicon: eksploracja](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Logo+%26+Favicon.html) | exploration | — | nie dotyczy | — |
| [Pulpit nauczyciela: kierunek A](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Teacher+Direction+A.html) | exploration | — | nie dotyczy | — |
| [Pulpit nauczyciela: kierunek B](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Teacher+Direction+B.html) | exploration | — | nie dotyczy | — |
| [Ulotki reklamowe Facebook](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+FB+Ad+Fliers.html) | marketing/brand | — | nie dotyczy | — |
| [Karta lekcji (Na głos, 1180x820)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lesson+Card.html) | screen | — | nie wdrożony | — |
| [Lekcja na żywo (iPad na pulpicie, 1180x820)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Tablet+Live+Lesson.html) | screen | — | nie wdrożony | #1937 |
| [Lista "Na głos" (pełna i boczna)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lista+na+glos.html) | screen | — | nie wdrożony | — |
| [Lista "Na głos" (pion 1080x1920)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Na+glos+1080x1920.html) | screen | — | nie wdrożony | — |
| [Podsumowanie lekcji (PDF A4) v2](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Podsumowanie+lekcji+PDF+v2.dc.html) | print/PDF | — | nie wdrożony | — |
| [Podsumowanie lekcji (PDF A4), runda 3](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Podsumowanie+lekcji+PDF.dc.html) | print/PDF | — | nie wdrożony | — |
| [Pulpit nauczyciela: stan pusty](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Empty+State.html) | screen | /dashboard | nie wdrożony | — |
| [Ustawienia: Branding](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Settings+Branding.html) | screen | /dashboard/settings | nie wdrożony | — |
| [Ustawienia: Członkowie](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Settings+Members.html) | screen | /dashboard/settings | nie wdrożony | — |
| [Auth: wybór roli](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Auth+Role+Select.html) | screen | /onboarding | wdrożony wg designu | #1775 |
| [Eksplorator gryfu (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Fretboard+Explorer.html) | screen | /dashboard/fretboard, /fretboard | wdrożony wg designu | #1695, #1696, #1872 |
| [Eksplorator gryfu (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Fretboard+Explorer+Mobile.html) | mobile screen | /dashboard/fretboard, /fretboard | wdrożony wg designu | #1695 |
| [Formularz lekcji](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lesson+Form.html) | screen | /dashboard/lessons/new, /dashboard/lessons/[id]/edit | wdrożony wg designu | #1789, #1790 |
| [Formularz ucznia](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Student+Form.html) | screen | /dashboard/users/new | wdrożony wg designu | #1767 |
| [Formularz utworu (mobile, kreator "Canto")](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Song+Form+Mobile.html) | mobile screen | /dashboard/songs/new | wdrożony wg designu | #1588 |
| [Formularz utworu (wariant A, desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Song+Form+A.html) | screen | /dashboard/songs/new, /dashboard/songs/[id]/edit | wdrożony wg designu | #1588, #1589 |
| [Formularz zadania domowego](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Assignment+Form.html) | screen | /dashboard/assignments/new, /dashboard/assignments/[id]/edit | wdrożony wg designu | #1665, #1666 |
| [Karta ucznia: zagrożony](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Student+Detail+-At+Risk-.html) | screen | /dashboard/users/[id] | wdrożony wg designu | #1765 |
| [Karta ucznia: zdrowy](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Student+Detail+-Healthy-.html) | screen | /dashboard/users/[id] | wdrożony wg designu | #1765 |
| [Lista lekcji (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lesson+List.html) | screen | /dashboard/lessons | wdrożony wg designu | #1787 |
| [Lista lekcji (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lesson+List+Mobile.html) | mobile screen | /dashboard/lessons | wdrożony wg designu | #1927, #1787 |
| [Lista lekcji ucznia](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lesson+List+Student.html) | screen | /dashboard/lessons | wdrożony wg designu | #1787 |
| [Lista utworów (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Song+List.html) | screen | /dashboard/songs | wdrożony wg designu | #1579 |
| [Logo: "The Pick" (finał)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Logo+Final+%28The+Pick%29.html) | marketing/brand | — | wdrożony wg designu | — |
| [Logowanie](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Auth+Sign+In.html) | screen | /sign-in | wdrożony wg designu | #1750 |
| [Onboarding nauczyciela](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Onboarding+Teacher.html) | screen | /onboarding | wdrożony wg designu | #1775 |
| [Onboarding ucznia](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Onboarding+Student.html) | screen | /onboarding | wdrożony wg designu | #1775, #2018 |
| [Panel rodzica](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Parent+Dashboard.html) | screen | /dashboard | wdrożony wg designu | #1763 |
| [Powiadomienia (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Notifications+Mobile.html) | mobile screen | /dashboard/notifications | wdrożony wg designu | #1811 |
| [Powiadomienia / aktywność (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Notifications.html) | screen | /dashboard/notifications | wdrożony wg designu | #1811 |
| [Pulpit administratora (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Admin+Dashboard.html) | screen | /dashboard | wdrożony wg designu | #2024, #1636, #1637 |
| [Pulpit administratora (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Admin+Dashboard+Mobile.html) | mobile screen | /dashboard | wdrożony wg designu | #2024 |
| [Pulpit nauczyciela (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Teacher+Dashboard.html) | screen | /dashboard | wdrożony wg designu | #1761, #2025, #2026 |
| [Pulpit nauczyciela (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Teacher+Dashboard+Mobile.html) | mobile screen | /dashboard | wdrożony wg designu | #1761 |
| [Pulpit ucznia (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Student+Dashboard.html) | screen | /dashboard | wdrożony wg designu | #1762 |
| [Pulpit ucznia (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Student+Dashboard+Mobile.html) | mobile screen | /dashboard | wdrożony wg designu | #1762 |
| [Statystyki repertuaru (admin)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Statystyki+repertuaru.html) | screen | /dashboard/admin/repertoire-stats | wdrożony wg designu | #1621 |
| [Strona główna (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Landing+Page+Desktop.html) | screen | / | wdrożony wg designu | #1871, #2109, #2110 |
| [Szczegóły lekcji (desktop)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lesson+Detail.html) | screen | /dashboard/lessons/[id] | wdrożony wg designu | #1788 |
| [Szczegóły lekcji (mobile)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Lesson+Detail+Mobile.html) | mobile screen | /dashboard/lessons/[id] | wdrożony wg designu | #1788 |
| [Szczegóły utworu](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Song+Detail.html) | screen | /dashboard/songs/[id] | wdrożony wg designu | #1580 |
| [Zadania domowe nauczyciela](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Assignments+Teacher.html) | screen | /dashboard/assignments | wdrożony wg designu | #1663, #1667 |
| [Zadania domowe ucznia (master-detail)](https://claude.ai/design/p/40c432dc-2ce4-454c-9951-85656d2b4cff?file=Strummy+-+Assignments+Student.html) | screen | /dashboard/assignments | wdrożony wg designu | #1664, #1663 |
| [E-maile v1 (stan sprzed redesignu)](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv1%2F+%286+plik%C3%B3w%3A+admin-error-alert%2C+assignment-overdue-alert%2C+lesson-reminder%2C+student-welcome%2C+song-mastery-achievement%2C+weekly-insights%29) | e-mail | — | nie dotyczy | — |
| [E-mail v2: alert błędu systemu (admin)](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv2%2Fadmin-error-alert.html) | e-mail | — | wdrożony wg designu | — |
| [E-mail v2: opanowanie utworu](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv2%2Fsong-mastery-achievement.html) | e-mail | — | wdrożony wg designu | #2207 |
| [E-mail v2: powitanie ucznia](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv2%2Fstudent-welcome.html) | e-mail | — | wdrożony wg designu | #2019 |
| [E-mail v2: przypomnienie o lekcji](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv2%2Flesson-reminder.html) | e-mail | — | wdrożony wg designu | #1819 |
| [E-mail v2: szablon bazowy](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv2%2Fbase-template.html) | e-mail | — | wdrożony wg designu | #1826 |
| [E-mail v2: tygodniowe podsumowanie nauczyciela](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv2%2Fweekly-insights.html) | e-mail | — | wdrożony wg designu | #1822 |
| [E-mail v2: zadanie przeterminowane](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=emails%2Fv2%2Fassignment-overdue-alert.html) | e-mail | — | wdrożony wg designu | #1677 |
| [Przegląd redesignu e-maili (v1 vs v2)](https://claude.ai/design/p/8bbd0596-96af-4c0a-9fbc-3c96fd9f43ba?file=Strummy+Email+Redesign.dc.html) | exploration | — | wdrożony wg designu | — |

## Kroki
1. Przejrzeć 116 niepewnych par design → Funkcja (`review.json`, średnia pewność bez zgodnej trasy i niska) i przypiąć trafne (`opj set ID --design-link …`).
2. Zdecydować, czy kopia designów idzie do repo (PR do `dev`: `design-mockups/claude-design-2026-12-06/` + aktualizacja `STATUS.md`); repo jest publiczne.
3. Ekrany bez designu (niżej) — zdecydować, które potrzebują designu przed dalszą pracą.

## Ekrany z UI bez designu w żadnym projekcie
- Rozliczenia ucznia/rodzica (`/dashboard/billing`) i bloki rozliczeń na karcie ucznia
- Kalendarz (`/dashboard/calendar`, konflikty)
- Lista użytkowników (`/dashboard/users`)
- Repertuar ucznia (`/dashboard/repertoire`), dziennik ćwiczeń (`/dashboard/practice`)
- Ocena umiejętności, `/dashboard/my-skills`
- Szczegóły zadania i szablony zadań
- Kursy teorii; asystent AI (hub, czat, historia); biblioteka ćwiczeń; tablica zadań; prośby o utwory
- Formularz dla nauczycieli `/for-teachers`; strony prywatności, beta, regulaminu
- Auth: zapomniane hasło, reset hasła, przyjęcie zaproszenia; maile auth w `public/email/*.html`
- Admin: Lab, debug, prompty, jakość danych; zakładka produkcji utworu (nagrania, posty)

## Kryteria ukończenia
Niepewne pary rozstrzygnięte; decyzja o kopii w repo; luki bez designu mają decyzję.

## Testy
nie dotyczy (spis, bez kodu).

## Poza zakresem
Wdrażanie designów; nowe designy.

## Notatki
Bez funkcji: praca przekrojowa (spis designów wszystkich modułów). Stan „wdrożony” wg `STATUS.md` z października i struktury kodu na `origin/dev`; dla Song List, Song List Mobile, Statystyk repertuaru, Notifications desktop i Landing Mobile bez porównania zrzutów.
