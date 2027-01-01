# Analiza treści landingu przed kampanią w socialach

**Date**: 2026-12-21
**Author**: Claude (sesja z właścicielem)
**Scope**: polskie teksty strony głównej (`components/landing/`, `messages/pl.json` → `Landing.*`), strona `/for-teachers`, nota o becie, metadane, ścieżka od kliknięcia do konta. Angielska wersja nie była czytana.

## Cel

Właściciel chce wkrótce pokazać Strummy w mediach społecznościowych i proponować nowym nauczycielom gitary korzystanie za darmo. Pytanie: czy treść strony jest gotowa na taki ruch.

## Wniosek

Treść jest dobra dla kogoś, kto już wie, czym jest Strummy. Nie jest jeszcze gotowa na ruch z sociali i obietnicę „korzystaj za darmo”. Największy problem to rozjazd między obietnicą a tym, co nauczyciel może zrobić po kliknięciu, a nie sam tekst.

## Co działa

- **Nagłówek trafia w konkretny ból**: „co robiliśmy ostatnim razem?” to zdanie, które nauczyciel zna z własnej głowy.
- **Sekcja „Pewien czwartek”** to najlepszy materiał na sociale: gotowe pary przed/po, każda nadaje się na osobny post.
- **Wiarygodność założyciela**: „wciąż uczę, używam tego codziennie” plus zdjęcie. To odróżnia Strummy od anonimowego SaaS.
- **Nota o becie jest uczciwa**: gdzie leżą dane, brak gwarancji dostępności, usunięcie danych na prośbę.
- **Formularz zapisuje źródło** z `?source=` albo `utm_source` (`components/for-teachers/useTeacherLeadForm.ts`), więc da się zmierzyć, który post przyprowadził zgłoszenie.

## Co blokuje kampanię

1. **Nie ma samodzielnej rejestracji.** `/sign-up` wpuszcza tylko osoby, które nauczyciel już dodał (`lib/auth/signup-gate.ts`). Nowy nauczyciel może obejrzeć demo albo wypełnić formularz i czekać na odpowiedź. Obietnica „za darmo, bez karty” sugeruje, że zacznie od razu.
2. **Link w socialach nie będzie miał obrazka.** Brak `openGraph`, `twitter` i pliku `opengraph-image`; `app/page.tsx` ustawia tylko tytuł i opis, a domyślny tytuł w `app/layout.tsx` jest po angielsku.
3. **Przyciski mówią różne rzeczy.** „Zobacz demo”, „Otwórz demo pracowni”, „Przydałoby się? Napisz do mnie”, „Napisz, czego potrzebujesz”. Żaden nie mówi „Załóż darmowe konto” ani „Dołącz do bety”.
4. **Brak dowodu od innych nauczycieli.** Jedyny głos to założyciel. „Uczciwe liczby” (wydania, testy automatyczne) przemawiają do programisty, nie do nauczyciela gitary.
5. **Nauczyciel nie dowie się, ile to pracy na start.** Brak odpowiedzi na pytania: jak przenieść uczniów, czy uczeń musi coś instalować, co z rodzicami, co będzie po becie i kiedy.

## Mniejsze uwagi do tekstu

| Miejsce                                                 | Uwaga                                                                                     |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `Landing.howItWorks.headlineEmphasis`                   | „Cała reszta dzieje się automatycznie” obiecuje więcej, niż pokazują trzy kroki           |
| `Landing.dayInTheLife.after4`                           | „Administracja działa się sama” brzmi jak tłumaczenie                                     |
| `Landing.strips.honestNumbersPrefix`                    | „Mały zespół” przy „jeden pracujący nauczyciel” w nocie o becie to sprzeczność            |
| `landing.data.ts`, `Landing.heroDashboard.greetingName` | przykładowe osoby mają angielskie imiona, a kampania celuje w polskich nauczycieli        |
| `Landing.features.feature0Body`                         | „To, co od dawna chciałeś zbudować w Notion” zawęża odbiorcę do osób technicznych         |
| całość                                                  | forma męska („zostałeś nauczycielem”, „chciałeś”); nauczycielki mogą poczuć się pominięte |
| `Landing.Hero.Copy.tsx`                                 | przełącznik „Dla ucznia” rozmywa przekaz, gdy kampania jest tylko do nauczycieli          |

## Rekomendacja — kolejność przed pierwszym postem

1. Zdecydować ścieżkę wejścia. Propozycja: zostać przy zaproszeniach, ale nazwać to wprost („Zapisz się do bety, odpiszę w 48 godzin i założę Ci konto”), z jednym przyciskiem na całej stronie.
2. Dodać obraz do udostępniania i polskie metadane strony głównej.
3. Dopisać krótką sekcję „Jak zacząć” (3 kroki, ile minut) oraz FAQ z pytaniami z punktu 5 powyżej.
4. Poprawić teksty z tabeli.
5. Zebrać 2–3 cytaty od nauczycieli, nawet z pierwszych rozmów po kampanii.

Materiał na posty już jest: pary przed/po z „Pewnego czwartku”, nagranie ekranu z demo i historia założyciela. Każdy link warto oznaczyć `?source=` z nazwą kanału.

Warunki wstępne spoza treści (gotowość produktu na wielu nauczycieli) są w trackerze właściciela, nie w tym dokumencie.

## Powiązane

- Design nowej wersji landingu z animacjami powstał tego samego dnia w Claude Design (prywatny artefakt właściciela, „Strummy — landing z animacjami”); uwagi z tego dokumentu nie są w nim jeszcze uwzględnione.
- Przy okazji designu: mały tekst w `--gold-2` i `--ink-4` na tle `--ivory` ma kontrast około 3:1 przy wymaganym 4,5:1.
