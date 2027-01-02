import { emailDetails, missingEmailField } from './email-draft.helpers';
import { EMPTY_EMAIL_FIELDS } from '../EmailDraftGenerator.Fields';

describe('e-mail draft input', () => {
  it('requires the amount of a payment reminder and the achievement of a celebration', () => {
    expect(missingEmailField('payment_reminder', EMPTY_EMAIL_FIELDS)).toBe('emailAmountRequired');
    expect(missingEmailField('milestone_celebration', EMPTY_EMAIL_FIELDS)).toBe(
      'emailAchievementRequired'
    );
    expect(missingEmailField('lesson_reminder', EMPTY_EMAIL_FIELDS)).toBeNull();
    expect(
      missingEmailField('payment_reminder', { ...EMPTY_EMAIL_FIELDS, amount: '150' })
    ).toBeNull();
  });

  it('gives a lesson reminder its date, its time and the songs to practise', () => {
    const fields = {
      ...EMPTY_EMAIL_FIELDS,
      lessonDate: '2027-03-05',
      lessonTime: '16:30',
      practiceSongs: 'Wonderwall',
    };
    expect(emailDetails('lesson_reminder', fields, 'en')).toEqual({
      lesson_date: '2027-03-05',
      lesson_time: '16:30',
      practice_songs: 'Wonderwall',
      language: 'English',
    });
  });

  it('dates a payment reminder in the screen locale', () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-03-05T12:00:00Z'));
    const fields = { ...EMPTY_EMAIL_FIELDS, amount: ' 150 ' };
    expect(emailDetails('payment_reminder', fields, 'pl')).toEqual({
      amount: '150',
      due_date: new Date().toLocaleDateString('pl'),
      language: 'Polish',
    });
    expect(emailDetails('payment_reminder', fields, 'en').language).toBe('English');
    jest.useRealTimers();
  });
});
