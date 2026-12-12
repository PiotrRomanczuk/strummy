import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { AVATAR_COLORS } from '@/schemas/StudentIntakeSchema';
import { CreateStudentFormPreview } from './CreateStudentForm.Preview';

const baseProps = {
  name: 'Emilia Jankowska',
  instrument: 'Guitar',
  skillLevel: 'beginner',
  avatarColor: AVATAR_COLORS[0],
  lessonDay: 4 as const,
  lessonTime: '17:00',
  lessonDuration: 45,
  lessonRate: '',
};

describe('CreateStudentFormPreview', () => {
  it('shows day, 24 h time and length in Polish, with the level from the translations', () => {
    renderPolish(<CreateStudentFormPreview {...baseProps} />);

    expect(screen.getByText('Gitara · Początkujący')).toBeInTheDocument();
    expect(screen.getByText('czwartek, 17:00 · 45 min')).toBeInTheDocument();
    expect(screen.getByText('bez konta, do zaproszenia')).toBeInTheDocument();
    expect(screen.getByText('EJ')).toBeInTheDocument();
  });

  it('never prints AM/PM or a raw stored value', () => {
    renderPolish(
      <CreateStudentFormPreview
        {...baseProps}
        lessonTime="16:00"
        skillLevel="intermediate"
        lessonRate=" 120 "
      />
    );

    expect(screen.getByText('czwartek, 16:00 · 45 min')).toBeInTheDocument();
    expect(screen.getByText('Gitara · Średnio zaawansowany')).toBeInTheDocument();
    expect(screen.getByText('120 zł')).toBeInTheDocument();
    expect(screen.queryByText(/AM|PM|beginner|Thursday/)).not.toBeInTheDocument();
  });

  it('falls back to a placeholder name, no time and a dash for the rate', () => {
    renderPolish(<CreateStudentFormPreview {...baseProps} name="" lessonTime="" />);

    expect(screen.getByText('Nowy uczeń')).toBeInTheDocument();
    expect(screen.getByText('czwartek · 45 min')).toBeInTheDocument();
    expect(screen.getByText('—', { selector: 'span' })).toBeInTheDocument();
  });
});
