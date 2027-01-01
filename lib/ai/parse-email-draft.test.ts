import { parseEmailDraft } from './parse-email-draft';

describe('parseEmailDraft', () => {
  it.each([
    ['Subject: Lesson on Friday\n\nHi Emma,\nsee you.', 'Lesson on Friday', 'Hi Emma,\nsee you.'],
    ['**Subject:** Lesson on Friday\n\nHi!', 'Lesson on Friday', 'Hi!'],
    ['Temat: Lekcja w piątek\r\n\r\nCześć!', 'Lekcja w piątek', 'Cześć!'],
    ['Hi Emma, see you.', '', 'Hi Emma, see you.'],
    ['Subject: Only a subject so far', 'Only a subject so far', ''],
  ])('reads %j', (content, subject, body) => {
    expect(parseEmailDraft(content)).toEqual({ subject, body });
  });
});
