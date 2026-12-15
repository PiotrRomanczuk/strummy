import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { createPromptTemplate, type PromptTemplateRow } from '@/app/actions/admin/prompts';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
// Imported before PromptsClient so the select mock below can hand it out.
import * as mockNativeSelect from '@/lib/testing/select-native-shim';
import { PromptsClient } from './PromptsClient';
import { validateAddForm, EMPTY_ADD_FORM } from './prompts-add.helpers';

jest.mock('@/app/actions/admin/prompts', () => ({
  updatePromptTemplate: jest.fn(),
  createPromptTemplate: jest.fn(),
}));
// Radix Select opened inside the Radix Dialog loops forever in jsdom (heap
// exhaustion), so this suite swaps it for a native <select> with the same props.
jest.mock('@/components/ui/select', () => mockNativeSelect);
jest.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }));

const createMock = createPromptTemplate as jest.Mock;

const CREATED: PromptTemplateRow = {
  id: 'new1',
  name: 'Plan powrotu',
  description: null,
  category: 'practice_plan',
  prompt_template: 'Treść nowego szablonu',
  variables: null,
  is_active: true,
  is_system: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  created_by: null,
};

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole('button', { name: 'Dodaj szablon' })[0]);
  await user.type(await screen.findByLabelText(/Nazwa/), 'Plan powrotu');
  await user.selectOptions(screen.getByLabelText(/Kategoria/), 'practice_plan');
  await user.type(screen.getByLabelText(/Treść szablonu/), 'Treść nowego szablonu');
  await user.click(screen.getByRole('button', { name: 'Dodaj' }));
}

describe('adding a prompt template', () => {
  beforeEach(() => createMock.mockReset());

  it('shows the add button in the header and in the empty state', () => {
    renderPolish(<PromptsClient initialPrompts={[]} header={<h1>Prompty AI</h1>} />);
    expect(screen.getAllByRole('button', { name: 'Dodaj szablon' })).toHaveLength(2);
  });

  it('validates required fields before calling the action', async () => {
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={[]} header={null} />);
    await user.click(screen.getAllByRole('button', { name: 'Dodaj szablon' })[0]);
    await user.click(await screen.findByRole('button', { name: 'Dodaj' }));
    expect(screen.getAllByText('To pole jest wymagane.')).toHaveLength(3);
    expect(createMock).not.toHaveBeenCalled();
  });

  it('adds the new card to the list without reload', async () => {
    createMock.mockResolvedValue({ success: true, prompt: CREATED });
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={[]} header={null} />);
    await fillAndSubmit(user);
    expect(createMock).toHaveBeenCalledWith({
      name: 'Plan powrotu',
      category: 'practice_plan',
      description: '',
      prompt_template: 'Treść nowego szablonu',
    });
    expect(await screen.findByText('Treść nowego szablonu')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plany ćwiczeń', level: 2 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows an action error in the dialog and keeps the data', async () => {
    createMock.mockResolvedValue({ error: 'db exploded' });
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={[]} header={null} />);
    await fillAndSubmit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się dodać szablonu.');
    expect(screen.queryByText(/db exploded/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Nazwa/)).toHaveValue('Plan powrotu');
  });

  it('explains that a test account cannot add', async () => {
    createMock.mockResolvedValue({ error: TEST_ACCOUNT_MUTATION_ERROR });
    const user = userEvent.setup();
    renderPolish(<PromptsClient initialPrompts={[]} header={null} />);
    await fillAndSubmit(user);
    expect(
      await screen.findByText('Na koncie testowym zmiany nie są zapisywane.')
    ).toBeInTheDocument();
  });
});

describe('validateAddForm', () => {
  it('accepts a complete form and flags empty or too long fields', () => {
    const ok = { name: 'a', category: 'custom', description: '', prompt_template: 'x' };
    expect(validateAddForm(ok)).toEqual({});
    expect(validateAddForm(EMPTY_ADD_FORM)).toEqual({
      name: 'required',
      category: 'required',
      prompt_template: 'required',
    });
    expect(validateAddForm({ ...ok, name: 'a'.repeat(121) })).toEqual({ name: 'tooLong' });
  });
});
