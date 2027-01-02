/** The texts of the mails that a lesson was cancelled, moved, or takes place after all. */
export const lessonCancelled = {
  en: {
    subject: 'Lesson Cancelled',
    kicker: 'Lessons',
    heading: 'Lesson cancelled',
    intro: 'We wanted to let you know that your upcoming guitar lesson has been cancelled.',
    guardianIntro: (child: string) =>
      `We wanted to let you know that the upcoming guitar lesson for ${child} has been cancelled.`,
    date: 'Date',
    time: 'Time',
    teacher: 'Teacher',
    reason: 'Reason',
    outro:
      'We apologize for any inconvenience. Please reach out to your teacher to reschedule at a time that works for both of you.',
    preheader: (date: string) => `The lesson on ${date} has been cancelled`,
    footer: 'We look forward to seeing you at your next lesson!',
    cta: 'Reschedule Lesson',
  },
  pl: {
    subject: 'Lekcja odwołana',
    kicker: 'Lekcje',
    heading: 'Lekcja odwołana',
    intro: 'Twoja najbliższa lekcja gitary została odwołana.',
    guardianIntro: (child: string) => `Lekcja gitary ucznia ${child} została odwołana.`,
    date: 'Data',
    time: 'Godzina',
    teacher: 'Nauczyciel',
    reason: 'Powód',
    outro: 'Przepraszamy za kłopot. Nowy termin ustal ze swoim nauczycielem.',
    preheader: (date: string) => `Lekcja odwołana: ${date}`,
    footer: 'Do zobaczenia na następnej lekcji!',
    cta: 'Umów nowy termin',
  },
} as const;

export const lessonRescheduled = {
  en: {
    subject: 'Lesson Rescheduled',
    kicker: 'Lessons',
    heading: 'Lesson rescheduled',
    intro:
      'Your guitar lesson time has been changed. Please make note of the new date and time below.',
    guardianIntro: (child: string) =>
      `The time of the guitar lesson for ${child} has been changed. Please make note of the new date and time below.`,
    previous: 'Previous time',
    next: 'New time',
    moment: (date: string, time: string) => `${date} at ${time}`,
    outro: 'If the new time does not suit you, please contact your teacher directly.',
    teacher: 'Teacher',
    preheader: (moment: string) => `The lesson has been moved to ${moment}`,
    footer: "Add this to your calendar so you don't forget!",
  },
  pl: {
    subject: 'Zmiana terminu lekcji',
    kicker: 'Lekcje',
    heading: 'Zmiana terminu lekcji',
    intro: 'Termin Twojej lekcji gitary się zmienił. Zapisz nową datę i godzinę.',
    guardianIntro: (child: string) =>
      `Termin lekcji gitary ucznia ${child} się zmienił. Zapisz nową datę i godzinę.`,
    previous: 'Poprzedni termin',
    next: 'Nowy termin',
    moment: (date: string, time: string) => `${date}, godz. ${time}`,
    outro: 'Jeśli nowy termin Ci nie pasuje, napisz bezpośrednio do nauczyciela.',
    teacher: 'Nauczyciel',
    preheader: (moment: string) => `Nowy termin lekcji: ${moment}`,
    footer: 'Dodaj nowy termin do kalendarza, żeby o nim nie zapomnieć!',
  },
} as const;

export const lessonRestored = {
  en: {
    subject: 'Lesson Takes Place After All',
    kicker: 'Lessons',
    heading: 'The lesson takes place after all',
    intro:
      'Your guitar lesson that was cancelled is back on, at the same time. Please ignore the earlier message about the cancellation.',
    guardianIntro: (child: string) =>
      `The guitar lesson for ${child} that was cancelled is back on, at the same time. Please ignore the earlier message about the cancellation.`,
    date: 'Date',
    time: 'Time',
    teacher: 'Teacher',
    outro: 'If this time no longer suits you, please contact your teacher directly.',
    preheader: (date: string) => `The lesson on ${date} takes place`,
    footer: 'See you at the lesson!',
  },
  pl: {
    subject: 'Lekcja jednak się odbędzie',
    kicker: 'Lekcje',
    heading: 'Lekcja jednak się odbędzie',
    intro:
      'Odwołana lekcja gitary jednak się odbędzie, w tym samym terminie. Wcześniejsza wiadomość o odwołaniu jest nieaktualna.',
    guardianIntro: (child: string) =>
      `Odwołana lekcja gitary ucznia ${child} jednak się odbędzie, w tym samym terminie. Wcześniejsza wiadomość o odwołaniu jest nieaktualna.`,
    date: 'Data',
    time: 'Godzina',
    teacher: 'Nauczyciel',
    outro: 'Jeśli ten termin już Ci nie pasuje, napisz bezpośrednio do nauczyciela.',
    preheader: (date: string) => `Lekcja się odbędzie: ${date}`,
    footer: 'Do zobaczenia na lekcji!',
  },
} as const;

/** One notification type, two messages: moved, or planned again for the time it was cancelled at. */
export const movedLessonTexts = ({ isRestored }: Record<string, unknown>) =>
  isRestored ? lessonRestored : lessonRescheduled;
