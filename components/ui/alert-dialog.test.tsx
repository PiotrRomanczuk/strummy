import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './alert-dialog';

const renderDialog = (onConfirm: () => void) =>
  render(
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Usunąć utwór „Zombie”?</AlertDialogTitle>
          <AlertDialogDescription>Zniknie z katalogu.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anuluj</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Usuń utwór</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

describe('AlertDialog', () => {
  it('renders the title, description and both buttons', () => {
    renderDialog(jest.fn());
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Usunąć utwór „Zombie”?')).toBeInTheDocument();
    expect(screen.getByText('Zniknie z katalogu.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anuluj' })).toBeInTheDocument();
  });

  it('calls the action handler when the destructive button is clicked', () => {
    const onConfirm = jest.fn();
    renderDialog(onConfirm);
    fireEvent.click(screen.getByRole('button', { name: 'Usuń utwór' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
