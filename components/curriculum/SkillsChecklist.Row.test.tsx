import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { SkillRow, type Row } from './SkillsChecklist.Row';

const row = (category: string) =>
  ({ skill: { id: 's1', name: 'Barre', category }, studentSkill: undefined }) as unknown as Row;

describe('SkillRow category', () => {
  it.each([
    ['Ear Training', 'Kształcenie słuchu'],
    ['Gear & Setup', 'Sprzęt i ustawienia'],
    ['Songwriting', 'Songwriting'],
  ])('shows %s as %s', (category, label) => {
    renderPolish(
      <SkillRow row={row(category)} canEdit={false} isUpdating={false} onUpdate={jest.fn()} />
    );
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
