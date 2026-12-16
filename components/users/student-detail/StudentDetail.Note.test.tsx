import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { TeacherNoteCard } from './StudentDetail.Note';

describe('TeacherNoteCard', () => {
  // #3744: the "Goals / notes" from the student form were saved and shown nowhere.
  it('shows the goals from the student form above the lesson notes', () => {
    renderWithIntl(<TeacherNoteCard lessons={[]} goals={'Fingerstyle\nby summer'} />);
    expect(screen.getByTestId('student-goals-note')).toHaveTextContent('Goals / notes');
    expect(screen.getByTestId('student-goals-note')).toHaveTextContent('Fingerstyle');
    expect(screen.queryByText('No teacher notes yet.')).not.toBeInTheDocument();
  });

  it('says there are no notes when there are neither goals nor lesson notes', () => {
    renderWithIntl(<TeacherNoteCard lessons={[]} />);
    expect(screen.getByText('No teacher notes yet.')).toBeInTheDocument();
    expect(screen.queryByTestId('student-goals-note')).not.toBeInTheDocument();
  });
});
