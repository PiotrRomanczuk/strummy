import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { updatePromptTemplate, type PromptTemplateRow } from '@/app/actions/admin/prompts';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { PromptsClient } from './PromptsClient';
import { groupByCategory } from './prompts.helpers';

jest.mock('@/app/actions/admin/prompts', () => ({
  updatePromptTemplate: jest.fn(),
}));

const updateMock = updatePromptTemplate as jest.Mock;

function row(overrides: Partial<PromptTemplateRow>): PromptTemplateRow {
  return {
    id: 'p1',
    name: 'Notatki z lekcji',
    description: 'Podsumowanie lekcji dla ucznia.',
    category: 'lesson_notes',
    prompt_template: 'Napisz podsumowanie {{notes}}',
    variables: { student_name: 'x', notes: 'y' },
    is_active: true,
    is_system: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    created_by: null,
    ...overrides,
  };
}

const PROMPTS = [
  row({ id: 'p1' }),
  row({
    id: 'p2',
    name: 'Zadanie domowe',
    category: 'practice_plan',
    is_active: false,
    is_system: false,
  }),
  row({ id: 'p3', name: 'Przypomnienie', category: 'lesson_notes', is_system: false }),
];

async function openEditor(user: ReturnType<typeof userEvent.setup>) {
  const [edit] = screen.getAllByRole('button', { name: 'Edytuj' });
  await user.click(edit);
  const field = screen.getByRole('textbox', { name: /Treść szablonu/ });
  await user.clear(field);
  await user.type(field, 'Nowa treść');
  return field;
}

describe('PromptsClient', () => {
  beforeEach(() => updateMock.mockReset());

  it('groups cards under a category heading and shows the badges', () => {
    renderPolish(<PromptsClient initialPrompts={PROMPTS} />);
    expect(screen.getByRole('heading', { name: 'Notatki z lekcji', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plany ćwiczeń', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Systemowy')).toBeInTheDocument();
    expect(screen.getByText('Nieaktywny')).toBeInTheDocument();
    expect(screen.getAllByText(/Zmienne:/)).toHaveLength(3);
  });

  it('shows the empty state without an add button', () => {
    renderPolish(<PromptsClient initialPrompts={[]} />);
    expect(screen.getByText('Nie ma jeszcze szablonów.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('collapses a long template until "Pokaż całość" is pressed', async () => {
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={[row({ prompt_template: 'a'.repeat(400) })]} />);
    await user.click(screen.getByRole('button', { name: 'Pokaż całość' }));
    expect(screen.getByRole('button', { name: 'Zwiń' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('saves, then shows the success message and the new text', async () => {
    updateMock.mockResolvedValue({ success: true });
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={PROMPTS} />);
    await openEditor(user);
    await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(updateMock).toHaveBeenCalledWith('p1', { prompt_template: 'Nowa treść' });
    expect(await screen.findByText('Zapisano szablon „Notatki z lekcji”.')).toBeInTheDocument();
    expect(screen.getByText('Nowa treść')).toBeInTheDocument();
  });

  it('shows a failed save under the field and keeps the text', async () => {
    updateMock.mockResolvedValue({ error: 'db exploded' });
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={PROMPTS} />);
    const field = await openEditor(user);
    await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się zapisać szablonu.');
    expect(screen.queryByText(/db exploded/)).not.toBeInTheDocument();
    expect(field).toHaveValue('Nowa treść');
  });

  it('explains that a test account cannot save', async () => {
    updateMock.mockResolvedValue({ error: TEST_ACCOUNT_MUTATION_ERROR });
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={PROMPTS} />);
    await openEditor(user);
    await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    await waitFor(() =>
      expect(screen.getByText('Na koncie testowym zmiany nie są zapisywane.')).toBeInTheDocument()
    );
  });
});

describe('groupByCategory', () => {
  it('keeps query order inside and between groups', () => {
    const groups = groupByCategory(PROMPTS);
    expect(groups.map((g) => g.category)).toEqual(['lesson_notes', 'practice_plan']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['p1', 'p3']);
  });
});
