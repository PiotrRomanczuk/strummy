import {
  countUnanswered,
  questionErrorKey,
  toChapterQuestion,
  toCourseQuestions,
} from './theory-questions.helpers';

const row = (id: string, lessonId: string, answer: string | null, name?: string | null) => ({
  id,
  lesson_id: lessonId,
  profile_id: 'p-1',
  body: `question ${id}`,
  answer,
  answered_at: answer === null ? null : '2026-12-21T12:00:00Z',
  created_at: '2026-12-21T10:00:00Z',
  student: name === undefined ? undefined : { full_name: name },
});

describe('theory question helpers', () => {
  it('maps a row to what the screens show', () => {
    expect(toChapterQuestion(row('q-1', 'l-1', 'yes'))).toEqual({
      id: 'q-1',
      body: 'question q-1',
      answer: 'yes',
      answeredAt: '2026-12-21T12:00:00Z',
      createdAt: '2026-12-21T10:00:00Z',
    });
  });

  it('joins course rows with chapter titles and drops questions of a removed chapter', () => {
    const list = toCourseQuestions(
      [row('q-1', 'l-1', null, ' Anna '), row('q-2', 'gone', null, 'Ola'), row('q-3', 'l-2', 'a')],
      [
        { id: 'l-1', title: 'One' },
        { id: 'l-2', title: 'Two' },
      ]
    );
    expect(list.map((q) => [q.id, q.lessonTitle, q.studentName])).toEqual([
      ['q-1', 'One', 'Anna'],
      ['q-3', 'Two', null],
    ]);
  });

  it('shows a blank or unreadable name as no name', () => {
    const [q] = toCourseQuestions([row('q-1', 'l-1', null, '  ')], [{ id: 'l-1', title: 'One' }]);
    expect(q.studentName).toBeNull();
  });

  it('counts the questions that wait for an answer', () => {
    const list = [row('a', 'l', null), row('b', 'l', 'x'), row('c', 'l', null)].map(
      toChapterQuestion
    );
    expect(countUnanswered(list)).toBe(2);
  });

  it('maps the fixed action errors to messages', () => {
    expect(questionErrorKey('Too many questions waiting for an answer', 'question')).toBe(
      'questionsErrorLimit'
    );
    expect(questionErrorKey('Invalid text', 'question')).toBe('questionsErrorInvalid');
    expect(questionErrorKey('Invalid text', 'answer')).toBe('courseQuestionsAnswerInvalid');
    expect(questionErrorKey('Not allowed', 'question')).toBe('questionsErrorNotAllowed');
    expect(questionErrorKey('Not authenticated', 'answer')).toBe('questionsErrorNotAllowed');
    expect(questionErrorKey('Could not save', 'answer')).toBe('questionsError');
  });
});
