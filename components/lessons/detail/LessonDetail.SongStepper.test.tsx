/**
 * Component tests: LessonSongStepper — optimistic stage change and the visible
 * rollback when the save fails (the action throws or returns `{ error }`).
 */
import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const updateLessonSongStatusMock = jest.fn();
jest.mock('@/app/dashboard/lessons/actions', () => ({
  updateLessonSongStatus: (...args: unknown[]) => updateLessonSongStatusMock(...args),
}));

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { LessonSongStepper } from './LessonDetail.SongStepper';

const FAILURE_TEXT = 'Nie udało się zapisać etapu. Spróbuj ponownie.';

const renderStepper = (props: Partial<React.ComponentProps<typeof LessonSongStepper>> = {}) =>
  renderPolish(
    <LessonSongStepper
      lessonId="lesson-1"
      songId="song-1"
      initialStatus="started"
      readOnly={false}
      {...props}
    />
  );

const stage = (label: string) => screen.getByRole('button', { name: `Ustaw status na ${label}` });

afterEach(() => updateLessonSongStatusMock.mockReset());

describe('LessonSongStepper', () => {
  it('names all five stages like the lessons list', () => {
    renderStepper();
    for (const label of ['Do nauki', 'Rozpoczęty', 'Zapamiętany', 'Gra z nagraniem', 'Opanowany']) {
      expect(stage(label)).toBeInTheDocument();
    }
    expect(stage('Rozpoczęty')).toHaveAttribute('aria-pressed', 'true');
  });

  // The phone and the desktop layout are both mounted, and an approved lesson draft writes stages.
  it('follows a stage that was changed elsewhere when the page brings it', async () => {
    const { rerender } = renderStepper({ initialStatus: 'started' });
    const props = { lessonId: 'lesson-1', songId: 'song-1', readOnly: false };

    rerender(<LessonSongStepper {...props} initialStatus="mastered" />);
    expect(stage('Opanowany')).toHaveAttribute('aria-pressed', 'true');
    expect(stage('Rozpoczęty')).toHaveAttribute('aria-pressed', 'false');

    // The same page again is not a change: what the teacher just chose stays.
    let finishSave: (value: unknown) => void = () => {};
    updateLessonSongStatusMock.mockReturnValue(new Promise((r) => (finishSave = r)));
    fireEvent.click(stage('Zapamiętany'));
    rerender(<LessonSongStepper {...props} initialStatus="mastered" />);
    expect(stage('Zapamiętany')).toHaveAttribute('aria-pressed', 'true');

    // Left unfinished, the save would keep the buttons of the next tests locked:
    // React ends no transition while another one is running.
    finishSave({ success: true });
    await waitFor(() => expect(stage('Zapamiętany')).toBeEnabled());
  });

  it('shows "slow tempo", a stage only a lesson has, as started', () => {
    renderStepper({ initialStatus: 'slow_tempo', readOnly: true });
    expect(screen.getByText('Rozpoczęty')).toBeInTheDocument();
  });

  it('moves to the clicked stage at once and saves it', async () => {
    let resolveSave: (value: unknown) => void = () => {};
    updateLessonSongStatusMock.mockReturnValue(new Promise((r) => (resolveSave = r)));
    renderStepper();

    fireEvent.click(stage('Zapamiętany'));

    // Optimistic: the new stage is current before the action has answered.
    expect(stage('Zapamiętany')).toHaveAttribute('aria-pressed', 'true');
    expect(updateLessonSongStatusMock).toHaveBeenCalledWith('lesson-1', 'song-1', 'remembered');
    resolveSave({ success: true });
    await waitFor(() => expect(stage('Zapamiętany')).not.toBeDisabled());
    expect(screen.queryByText(FAILURE_TEXT)).not.toBeInTheDocument();
  });

  it('restores the previous stage and says so when the action throws', async () => {
    updateLessonSongStatusMock.mockRejectedValue(new Error('Failed to update'));
    renderStepper();

    fireEvent.click(stage('Opanowany'));

    expect(await screen.findByText(FAILURE_TEXT)).toBeInTheDocument();
    expect(stage('Rozpoczęty')).toHaveAttribute('aria-pressed', 'true');
    expect(stage('Opanowany')).toHaveAttribute('aria-pressed', 'false');
  });

  it('treats a returned { error } as a failure too', async () => {
    updateLessonSongStatusMock.mockResolvedValue({ error: 'nope' });
    renderStepper();

    fireEvent.click(stage('Gra z nagraniem'));

    expect(await screen.findByText(FAILURE_TEXT)).toBeInTheDocument();
    expect(stage('Rozpoczęty')).toHaveAttribute('aria-pressed', 'true');
  });

  it('clears the message on the next attempt', async () => {
    updateLessonSongStatusMock.mockRejectedValueOnce(new Error('x'));
    renderStepper();
    fireEvent.click(stage('Opanowany'));
    await screen.findByText(FAILURE_TEXT);

    updateLessonSongStatusMock.mockResolvedValue({ success: true });
    fireEvent.click(stage('Opanowany'));

    await waitFor(() => expect(screen.queryByText(FAILURE_TEXT)).not.toBeInTheDocument());
    expect(stage('Opanowany')).toHaveAttribute('aria-pressed', 'true');
  });

  // The message says "try again", so it must never be on screen while the buttons are
  // still locked. Every DOM change is checked: the state in between lasts one render.
  it('says "try again" only once the buttons work again', async () => {
    updateLessonSongStatusMock.mockRejectedValue(new Error('x'));
    const { container } = renderStepper();
    const lockedWhileShown: boolean[] = [];
    const observer = new MutationObserver(() => {
      if (!screen.queryByText(FAILURE_TEXT)) return;
      lockedWhileShown.push((stage('Opanowany') as HTMLButtonElement).disabled);
    });
    observer.observe(container, { subtree: true, childList: true, attributes: true });

    fireEvent.click(stage('Opanowany'));
    await screen.findByText(FAILURE_TEXT);
    await waitFor(() => expect(stage('Opanowany')).toBeEnabled());
    observer.disconnect();

    expect(lockedWhileShown.length).toBeGreaterThan(0);
    expect(lockedWhileShown).not.toContain(true);
  });

  it('is a read-only bar with the current stage name for students', () => {
    renderStepper({ readOnly: true });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Rozpoczęty')).toBeInTheDocument();
  });
});
