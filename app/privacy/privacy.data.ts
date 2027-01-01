export const CONTACT = 'p.romanczuk@gmail.com';

export const LAST_UPDATED = '2 sierpnia 2026';

export type PolicySection = { id: string; heading: string; isList?: boolean; body: string[] };

/** The policy exists in Polish only. A legal text: do not reword it here. */
export const SECTIONS: PolicySection[] = [
  {
    id: 'administrator',
    heading: 'Administrator danych',
    body: [
      `Administratorem danych osobowych jest Piotr Romanczuk, kontakt: ${CONTACT}. Strummy działa obecnie jako projekt w fazie publicznej bety, prowadzony przez jedną osobę.`,
    ],
  },
  {
    id: 'dane',
    heading: 'Jakie dane przetwarzamy',
    isList: true,
    body: [
      'Dane konta: imię, nazwisko, adres e-mail, avatar, numer telefonu (opcjonalnie), rola (nauczyciel, uczeń, rodzic, admin).',
      'Dane lekcji: notatki, przypisane utwory, postępy, obecność, harmonogram — a jeśli połączysz Kalendarz Google, także zsynchronizowane terminy lekcji.',
      'Dane operacyjne: zdarzenia logowania i historia zmian w lekcjach, zadaniach i profilach, przechowywane w celu diagnozowania problemów.',
      'Treści przesyłane do funkcji AI (OpenRouter w chmurze lub Ollama lokalnie) wraz z odpowiedzią, aby można było później zweryfikować wynik. Nie wklejaj tam niczego, czego nie chcesz przechowywać.',
      'Jeśli połączysz konto Spotify — tytuły utworów i cechy audio, wyłącznie do wzbogacania biblioteki repertuaru.',
    ],
  },
  {
    id: 'podstawa',
    heading: 'Podstawa prawna przetwarzania',
    body: [
      'Świadczenie usługi (konto, lekcje, postępy) — art. 6 ust. 1 lit. b RODO: przetwarzanie niezbędne do wykonania usługi, na którą się zapisujesz.',
      'Diagnostyka błędów i bezpieczeństwo — art. 6 ust. 1 lit. f RODO: prawnie uzasadniony interes administratora w utrzymaniu działającej i bezpiecznej aplikacji.',
      'Integracje opcjonalne (Spotify, Kalendarz Google) i analityka użycia — art. 6 ust. 1 lit. a RODO: zgoda, włączana świadomie przez Ciebie w ustawieniach.',
    ],
  },
  {
    id: 'okres',
    heading: 'Okres przechowywania',
    body: [
      'Dane przechowujemy przez czas posiadania aktywnego konta. Po zgłoszeniu usunięcia konta w Ustawieniach dane są usuwane w ciągu 30 dni — w tym czasie usunięcie można cofnąć.',
    ],
  },
  {
    id: 'odbiorcy',
    heading: 'Odbiorcy danych',
    isList: true,
    body: [
      'Dane mogą być przetwarzane przez dostawców infrastruktury niezbędnych do działania usługi: bazę danych i hosting aplikacji, Sentry (monitoring błędów), PostHog (analityka), a jeśli korzystasz z danych funkcji — OpenRouter (dane mogą trafiać poza EOG), Google (Kalendarz) i Spotify.',
      'Dane nie są sprzedawane ani udostępniane nikomu poza wymienionymi dostawcami.',
    ],
  },
  {
    id: 'prawa',
    heading: 'Twoje prawa',
    body: [
      'Masz prawo do: dostępu do danych, ich sprostowania, usunięcia ("prawo do bycia zapomnianym"), ograniczenia przetwarzania, przenoszenia danych oraz sprzeciwu wobec przetwarzania opartego na uzasadnionym interesie.',
      `Aby skorzystać z tych praw, napisz na ${CONTACT}. Konto i powiązane dane możesz też usunąć samodzielnie w Ustawieniach.`,
      'Masz również prawo wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych (UODO), jeśli uznasz, że przetwarzanie narusza RODO.',
    ],
  },
  {
    id: 'dzieci',
    heading: 'Dane dzieci',
    body: [
      'Jeśli jesteś uczniem poniżej 16. roku życia, założenie konta i przetwarzanie Twoich danych wymaga zgody rodzica lub opiekuna prawnego. Konta uczniów zakłada nauczyciel, na zaproszenie — to on odpowiada za uzyskanie tej zgody przed wprowadzeniem danych ucznia.',
      `Rodzic może w każdej chwili poprosić o dane dziecka lub ich usunięcie, pisząc na ${CONTACT}.`,
    ],
  },
  {
    id: 'zmiany',
    heading: 'Zmiany polityki',
    body: [
      'O istotnych zmianach niniejszej polityki poinformujemy e-mailem lub komunikatem w aplikacji.',
    ],
  },
];
