/**
 * Component tests: Onboarding wizard shell.
 *
 * Covers role branching, the teacher studio step with its live preview, the
 * student "guitar journey" step, and the final persistence call.
 *
 * @see components/onboarding/Onboarding.tsx
 */
import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { render as rawRender } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import plMessages from '@/messages/pl.json';

const mockSave = jest.fn();
jest.mock('@/app/actions/onboarding', () => ({
  saveOnboarding: (...args: unknown[]) => mockSave(...args),
}));

import { Onboarding } from './Onboarding';

const setup = (firstName?: string) => {
  const user = userEvent.setup();
  render(<Onboarding firstName={firstName} />);
  return user;
};

const clickButton = (user: ReturnType<typeof userEvent.setup>, name: RegExp) =>
  user.click(screen.getByRole('button', { name }));

/** StepRole is a radiogroup: each role is a role="radio" button. */
const pickRole = (user: ReturnType<typeof userEvent.setup>, name: RegExp) =>
  user.click(screen.getByRole('radio', { name }));

describe('Onboarding', () => {
  beforeEach(() => {
    mockSave.mockReset();
    mockSave.mockResolvedValue({ ok: true });
  });

  it('opens on the role step with the primary action disabled', () => {
    setup();
    expect(
      screen.getByRole('heading', { name: /How will you use Strummy\s?\?/ })
    ).toBeInTheDocument();
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /I take lessons/ })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    expect(screen.getByRole('radio', { name: /I teach guitar/ })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled();
  });

  it('marks the chosen role as checked', async () => {
    const user = setup();
    await pickRole(user, /I teach guitar/);
    expect(screen.getByRole('radio', { name: /I teach guitar/ })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByRole('radio', { name: /I take lessons/ })).toHaveAttribute(
      'aria-checked',
      'false'
    );
  });

  it('routes the teacher branch: role → about → studio, updating the rail', async () => {
    const user = setup();
    await pickRole(user, /I teach guitar/);
    expect(screen.getByRole('button', { name: /Continue/ })).toBeEnabled();

    await clickButton(user, /Continue/);
    expect(screen.getByRole('heading', { name: /About you/ })).toBeInTheDocument();

    // Name is required to advance past "About you".
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled();
    await user.type(screen.getByLabelText('Your name'), 'Anna Nowak');
    await clickButton(user, /Continue/);

    expect(screen.getByRole('heading', { name: /Tell us about your studio/ })).toBeInTheDocument();
    // Rail reflects the teacher path.
    // No invite step: students are invited from the roster (add with an e-mail).
    expect(screen.queryByText('Invite students')).not.toBeInTheDocument();
    // The "first lesson" step is gone: the path is role, about, studio, done.
    expect(screen.queryByText('Schedule first lesson')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });

  it('live-updates the studio preview as the teacher edits fields', async () => {
    const user = setup();
    await pickRole(user, /I teach guitar/);
    await clickButton(user, /Continue/);
    await user.type(screen.getByLabelText('Your name'), 'Anna Nowak');
    await clickButton(user, /Continue/);

    expect(screen.getByText('Live preview')).toBeInTheDocument();
    expect(screen.getByText('Your studio name')).toBeInTheDocument();
    expect(screen.getByText(/^Lesson 45 min$/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Studio name'), 'Blue Note Studio');
    await user.type(screen.getByLabelText('Tagline'), 'Fingerstyle first');
    await user.type(screen.getByLabelText('City'), 'Kraków');

    expect(screen.getByText('Blue Note Studio')).toBeInTheDocument();
    expect(screen.getByText(/Fingerstyle first/)).toBeInTheDocument();
    expect(screen.getByText(/Lesson 45 min · Kraków/)).toBeInTheDocument();

    // Changing the default lesson length updates the preview.
    await user.click(screen.getByRole('button', { name: /60\s*min/ }));
    expect(screen.getByText(/^Lesson 60 min/)).toBeInTheDocument();

    // Toggling a "what you teach" chip flips its pressed state.
    const electric = screen.getByRole('button', { name: /Electric/ });
    expect(electric).toHaveAttribute('aria-pressed', 'false');
    await user.click(electric);
    expect(screen.getByRole('button', { name: /Electric/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('completes the teacher flow and persists a teacher payload', async () => {
    const user = setup('Sarah');
    await pickRole(user, /I teach guitar/);
    await clickButton(user, /Continue/);
    await user.type(screen.getByLabelText('Your name'), 'Anna Nowak');
    await clickButton(user, /Continue/);
    await user.type(screen.getByLabelText('Studio name'), 'Blue Note Studio');
    await clickButton(user, /Finish setup/); // → persist → done

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    const payload = mockSave.mock.calls[0][0];
    expect(payload.role).toBe('teacher');
    expect(payload.teacher.studioName).toBe('Blue Note Studio');
    expect(payload.teacher.defaultLessonMinutes).toBe(45);
    expect(payload.teacher.timezone).toBe('Europe/Warsaw');
    expect(payload.teacher.instrument).toBe('Guitar');
    // 1490: "I teach" is a request; the account stays pending until an admin
    // approves it, so it lands on the same screen it sees on every later visit
    // and there is no dashboard to send it to yet.
    expect(await screen.findByTestId('onboarding-pending')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /teacher account is waiting for approval/ })
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Go to dashboard/ })).not.toBeInTheDocument();
  });

  it('keeps the rail neutral until a role is picked, then follows the teacher path', async () => {
    const user = setup();
    expect(screen.getByText('Getting started')).toBeInTheDocument();
    expect(screen.getByText('This takes about three minutes.')).toBeInTheDocument();
    expect(screen.getByText('A few questions')).toBeInTheDocument();
    expect(screen.queryByText('Name, instrument, experience')).not.toBeInTheDocument();

    await pickRole(user, /I teach guitar/);
    expect(screen.getByText('Teacher setup')).toBeInTheDocument();
    expect(screen.getByText('Name, instrument, experience')).toBeInTheDocument();
    expect(screen.queryByText('A few questions')).not.toBeInTheDocument();
  });

  it('warns that the role cannot be changed later', () => {
    setup();
    expect(screen.getByRole('note')).toHaveTextContent(/cannot change your role/);
  });

  it('needs a name and a studio name, and defaults the timezone to Warsaw', async () => {
    const user = setup();
    await pickRole(user, /I teach guitar/);
    await clickButton(user, /Continue/);
    expect(screen.getByRole('button', { name: /Continue/ })).toBeDisabled();
    await user.type(screen.getByLabelText('Your name'), 'Anna Nowak');
    await clickButton(user, /Continue/);

    expect(screen.getByRole('button', { name: /Finish setup/ })).toBeDisabled();
    expect(screen.getByLabelText('Timezone')).toHaveValue('Europe/Warsaw');
    await user.type(screen.getByLabelText('Studio name'), 'Warsaw Guitar');
    expect(screen.getByRole('button', { name: /Finish setup/ })).toBeEnabled();
  });

  it('tells a would-be teacher up front that the account needs approval', () => {
    setup();
    expect(screen.getByRole('radio', { name: /I teach guitar/ })).toHaveTextContent(
      /An admin approves it/
    );
  });

  // 1495: the wizard starts from the level already on the profile.
  it('starts the journey from the stored skill level', async () => {
    const user = userEvent.setup();
    render(<Onboarding lockedRole="student" initialSkillLevel="intermediate" />);
    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));
    await clickButton(user, /Finish setup/);
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0].student.skillLevel).toBe('intermediate');
  });

  it('routes the student branch and gates the journey step on a goal', async () => {
    const user = setup();
    await pickRole(user, /I take lessons/);
    await clickButton(user, /Continue/);

    expect(screen.getByRole('heading', { name: /Where are you with guitar/ })).toBeInTheDocument();
    expect(screen.queryByTestId('journey-summary')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Finish setup/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Fingerstyle \/ classical/ }));
    expect(screen.getByTestId('journey-summary')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Finish setup/ })).toBeEnabled();
  });

  it('completes the student flow and persists a student payload', async () => {
    const user = setup('Emma');
    await pickRole(user, /I take lessons/);
    await clickButton(user, /Continue/);
    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));
    await user.click(screen.getByRole('button', { name: /Confident/ }));
    await clickButton(user, /Finish setup/);

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    const payload = mockSave.mock.calls[0][0];
    expect(payload.role).toBe('student');
    expect(payload.student.skillLevel).toBe('intermediate');
    expect(payload.student.goals).toContain('classics');
    expect(await screen.findByRole('heading', { name: /all set, Emma/ })).toBeInTheDocument();
  });

  it('carries the student’s guitars into the payload without gating the step', async () => {
    const user = setup('Emma');
    await pickRole(user, /I take lessons/);
    await clickButton(user, /Continue/);
    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));

    // Skippable by design — a goal alone already unlocks the step.
    expect(screen.getByRole('button', { name: /Finish setup/ })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /Acoustic \(steel-string\)/ }));
    await user.click(screen.getByRole('button', { name: /^Electric$/ }));
    await clickButton(user, /Finish setup/);

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0].student.guitars).toEqual(['acoustic', 'electric']);
  });

  it('treats "no guitar yet" as exclusive of owning one, in both directions', async () => {
    const user = setup('Emma');
    await pickRole(user, /I take lessons/);
    await clickButton(user, /Continue/);
    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));

    await user.click(screen.getByRole('button', { name: /Acoustic \(steel-string\)/ }));
    // Picking "none" clears the instruments...
    await user.click(screen.getByRole('button', { name: /I don't have one yet/ }));
    // ...and picking an instrument clears "none".
    await user.click(screen.getByRole('button', { name: /^Bass$/ }));
    await clickButton(user, /Finish setup/);

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0].student.guitars).toEqual(['bass']);
  });

  it('carries the teacher’s guitars into the payload', async () => {
    const user = setup('Sarah');
    await pickRole(user, /I teach guitar/);
    await clickButton(user, /Continue/);
    await user.type(screen.getByLabelText('Your name'), 'Anna Nowak');
    await user.click(screen.getByRole('button', { name: /Classical \(nylon\)/ }));
    await clickButton(user, /Continue/); // → studio
    await user.type(screen.getByLabelText('Studio name'), 'Blue Note Studio');
    await clickButton(user, /Finish setup/);

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0].teacher.guitars).toEqual(['classical']);
  });

  it('agrees with itself about how many steps there are', async () => {
    // The step eyebrow used to be hardcoded per step ("Step 2 of 5") while the
    // rail counted the real array (6), so production showed "STEP 2 OF 5"
    // directly above "Step 2 of 6" for the whole teacher flow. Both now derive
    // from the same source; this pins that they can never disagree again.
    const user = setup();
    await pickRole(user, /I teach guitar/);
    await clickButton(user, /Continue/); // → about

    const counters = screen.getAllByText(/Step \d+ of \d+/i).map((el) =>
      el
        .textContent!.match(/Step (\d+) of (\d+)/i)!
        .slice(1, 3)
        .join('/')
    );

    expect(counters.length).toBeGreaterThan(1);
    expect(new Set(counters).size).toBe(1);
  });

  it('surfaces a save error and stays on the final content step', async () => {
    mockSave.mockResolvedValue({ error: 'Failed to update profile' });
    const user = setup('Emma');
    await pickRole(user, /I take lessons/);
    await clickButton(user, /Continue/);
    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));
    await clickButton(user, /Finish setup/);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not save your answers. Try again.'
    );
    // The alert can render a tick before the retry button under a loaded runner: wait for it.
    await waitFor(() => expect(screen.getByRole('button', { name: /Try again/ })).toBeEnabled());
    expect(screen.getByRole('heading', { name: /Where are you with guitar/ })).toBeInTheDocument();
  });

  // A lost connection rejects instead of answering. The error screen replaced
  // the wizard then, and its "Try again" started from an empty one.
  it('keeps the answers when the connection drops, and the next try sends them', async () => {
    mockSave.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const user = setup('Emma');
    await pickRole(user, /I take lessons/);
    await clickButton(user, /Continue/);
    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));
    await user.click(screen.getByRole('button', { name: /Confident/ }));
    await clickButton(user, /Finish setup/);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not save your answers. Try again.'
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /Try again/ })).toBeEnabled());
    await clickButton(user, /Try again/);

    expect(await screen.findByRole('heading', { name: /all set, Emma/ })).toBeInTheDocument();
    expect(mockSave).toHaveBeenCalledTimes(2);
    expect(mockSave.mock.calls[1]).toEqual(mockSave.mock.calls[0]);
  });
});

/**
 * #1176: an invited student saw this whole screen in English, and the eyebrow
 * said "STEP 2" beside a rail that said "Step 1 of 2".
 */
describe('Onboarding for an invited student', () => {
  beforeEach(() => {
    mockSave.mockReset();
    mockSave.mockResolvedValue({ ok: true });
  });

  it('counts the journey as step 2 of 3 in both the eyebrow and the rail', () => {
    render(<Onboarding lockedRole="student" />);

    // Eyebrow, phone header and rail footer all say the same thing.
    const counters = screen.getAllByText(/Step \d of \d/);
    expect(counters.length).toBeGreaterThanOrEqual(3);
    for (const el of counters) expect(el.textContent).toMatch(/^Step 2 of 3/);
    expect(screen.getByText('Step 2 of 3 · about 1 min left')).toBeInTheDocument();
    expect(screen.queryByText('Step 1')).not.toBeInTheDocument();
  });

  it('lists the finished password step, the journey and the end in the rail', () => {
    render(<Onboarding lockedRole="student" />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Password');
    expect(items[0]).toHaveTextContent('✓');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[1]).toHaveTextContent('Your guitar journey');
    expect(items[2]).toHaveTextContent('Done');
    expect(items[2]).not.toHaveAttribute('aria-current');
  });

  it('keeps Finish disabled and says why until a goal is picked', async () => {
    const user = userEvent.setup();
    render(<Onboarding lockedRole="student" />);

    expect(screen.getByRole('button', { name: /Finish setup/ })).toBeDisabled();
    expect(screen.getByText('Pick at least one goal to continue.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));
    expect(screen.getByRole('button', { name: /Finish setup/ })).toBeEnabled();
    expect(screen.queryByText('Pick at least one goal to continue.')).not.toBeInTheDocument();
    expect(screen.getByText('You can change this later in settings.')).toBeInTheDocument();
  });

  it('links to the dashboard instead of retrying when setup is already complete', async () => {
    mockSave.mockResolvedValue({ error: 'Onboarding is already complete for this account' });
    const user = userEvent.setup();
    render(<Onboarding lockedRole="student" />);
    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));
    await user.click(screen.getByRole('button', { name: /Finish setup/ }));

    expect(await screen.findByText('This account has already finished setup.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to dashboard/ })).toHaveAttribute(
      'href',
      '/dashboard'
    );
    expect(
      screen.queryByRole('button', { name: /Finish setup|Try again/ })
    ).not.toBeInTheDocument();
  });

  it('promises nothing the app does not do once a goal is picked', async () => {
    const user = userEvent.setup();
    render(<Onboarding lockedRole="student" />);

    await user.click(screen.getByRole('button', { name: /Learn classic songs/ }));

    expect(screen.getByTestId('journey-summary')).toHaveTextContent(/your teacher sees them/);
    expect(screen.getByTestId('journey-summary')).not.toHaveTextContent(/Blackbird/);
  });

  it('is in Polish from the first screen to the last', async () => {
    const user = userEvent.setup();
    rawRender(
      <NextIntlClientProvider locale="pl" messages={plMessages}>
        <Onboarding firstName="Ola" lockedRole="student" />
      </NextIntlClientProvider>
    );

    expect(
      screen.getByRole('heading', { name: 'Na jakim etapie jesteś z gitarą?' })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/^Krok 2 z 3/).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('Hasło')).toBeInTheDocument();
    expect(screen.getByText('Konfiguracja ucznia')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Zakończ/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Grać znane utwory/ }));
    await user.click(screen.getByRole('button', { name: /Nie mam jeszcze gitary/ }));
    await user.click(screen.getByRole('button', { name: /Zakończ/ }));

    // What is stored stays language-independent: keys, not labels.
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0].student.goals).toEqual(['classics']);
    expect(mockSave.mock.calls[0][0].student.guitars).toEqual(['none']);
    expect(
      await screen.findByRole('heading', { name: 'Wszystko gotowe, Ola.' })
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Przejdź do pulpitu/ })).toHaveAttribute(
      'href',
      '/dashboard'
    );
  });
});

/** The save action answers in English; the student reads Polish. */
describe('Onboarding save errors in Polish', () => {
  const failWith = async (error: string) => {
    mockSave.mockReset();
    mockSave.mockResolvedValue({ error });
    const user = userEvent.setup();
    rawRender(
      <NextIntlClientProvider locale="pl" messages={plMessages}>
        <Onboarding lockedRole="student" />
      </NextIntlClientProvider>
    );
    await user.click(screen.getByRole('button', { name: /Grać znane utwory/ }));
    await user.click(screen.getByRole('button', { name: /Zakończ/ }));
  };

  it.each([
    ['Failed to update profile', 'Nie udało się zapisać odpowiedzi. Spróbuj ponownie.'],
    ['An unexpected error occurred', 'Nie udało się zapisać odpowiedzi. Spróbuj ponownie.'],
    ['Unauthorized', /Twoja sesja wygasła/],
    ['Invalid onboarding data', /Nie udało się odczytać odpowiedzi/],
  ])('shows %s as a Polish sentence with a retry button', async (error, expected) => {
    await failWith(error);

    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
    expect(screen.getByRole('alert')).not.toHaveTextContent(error);
    // The alert can render a tick before the retry button under a loaded runner: wait for it.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Spróbuj ponownie/ })).toBeEnabled()
    );
  });

  it('points an already finished account to the dashboard', async () => {
    await failWith('Onboarding is already complete for this account');

    expect(await screen.findByText('To konto ma już zakończoną konfigurację.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Przejdź do pulpitu/ })).toHaveAttribute(
      'href',
      '/dashboard'
    );
  });
});
