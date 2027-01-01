import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { ConversationItem } from '@/components/ai/chat/ConversationItem';

const conversation = {
  id: 'c1',
  title: 'Plan ćwiczeń',
  updated_at: '2026-12-06T10:00:00Z',
} as never;

function setup() {
  const onDelete = jest.fn();
  const onSelect = jest.fn();
  renderPolish(
    <ConversationItem
      conversation={conversation}
      isActive
      onSelect={onSelect}
      onDelete={onDelete}
    />
  );
  return { onDelete, onSelect };
}

describe('ConversationItem', () => {
  it('asks for confirmation before deleting', () => {
    const { onDelete } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Usuń rozmowę: Plan ćwiczeń' }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText('Usunąć „Plan ćwiczeń”?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Usuń' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('cancelling the confirmation keeps the conversation', () => {
    const { onDelete } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Usuń rozmowę: Plan ćwiczeń' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText('Plan ćwiczeń')).toBeInTheDocument();
  });

  it('selects on click', () => {
    const { onSelect } = setup();
    fireEvent.click(screen.getByText('Plan ćwiczeń'));
    expect(onSelect).toHaveBeenCalled();
  });
});
