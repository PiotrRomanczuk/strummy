import { verdict, type Measurement } from './measure';
import { isDashboard, type AuditRoute } from './routes';
import type { Action, TickBody } from './sim-proxy';

/**
 * The order of pages the simulator walks through, and what was found on
 * each. The proxy calls `onTick` whenever the page in Safari is ready; the
 * answer tells the page what to do next. One tour = every role in turn:
 * sign out, sign in (not for the public role), then every page of the role.
 */
export type SimRole = 'public' | 'student' | 'teacher' | 'admin';
type Step =
  | { kind: 'signout'; role: SimRole }
  | { kind: 'login'; role: SimRole; email: string; password: string }
  | { kind: 'measure'; role: SimRole; route: AuditRoute };

export type SimRow = {
  role: SimRole;
  file: string;
  pattern: string;
  url: string | null;
  state: 'measured' | 'redirected' | 'skipped' | 'error';
  finalPath?: string;
  note?: string;
  verdict?: string;
  hard?: string[];
  soft?: string[];
  device?: unknown;
  measurement?: Measurement;
};

export class SimTour {
  readonly rows: SimRow[] = [];
  private i = 0;
  private navigated = false;
  private loginAttempts = 0;
  private lastTick = Date.now();
  private finish!: () => void;
  readonly done = new Promise<void>((resolve) => (this.finish = resolve));

  constructor(private readonly steps: Step[]) {}

  static build(
    routes: AuditRoute[],
    creds: Record<Exclude<SimRole, 'public'>, { email: string; password: string }>
  ): SimTour {
    const steps: Step[] = [];
    for (const role of ['public', 'student', 'teacher', 'admin'] as SimRole[]) {
      steps.push({ kind: 'signout', role });
      if (role !== 'public') steps.push({ kind: 'login', role, ...creds[role] });
      for (const route of routes.filter((r) => (role === 'public') !== isDashboard(r))) {
        steps.push({ kind: 'measure', role, route });
      }
    }
    return new SimTour(steps);
  }

  get progress(): string {
    return `${this.i}/${this.steps.length}`;
  }

  onTick(body: TickBody): Action {
    this.lastTick = Date.now();
    const step = this.steps[this.i];
    if (!step) {
      this.finish();
      return { do: 'done' };
    }
    if (step.kind === 'signout') {
      if (body.path.startsWith('/sign-in')) return this.advance(body.path);
      return this.goto('/auth/signout');
    }
    if (step.kind === 'login') return this.onLogin(step, body.path);
    return this.onMeasure(step, body);
  }

  /** Called by a watchdog: the page went quiet. Returns a URL to reopen. */
  stalled(ms: number): string | null {
    if (Date.now() - this.lastTick < ms) return null;
    const step = this.steps[this.i];
    if (!step) return null;
    this.lastTick = Date.now();
    if (step.kind === 'measure') {
      this.record(step, 'error', { note: `no answer from the page in ${ms / 1000}s` });
      this.i++;
    }
    this.navigated = false;
    const next = this.steps[this.i];
    if (!next) return null;
    return next.kind === 'measure' ? (next.route.url ?? '/') : '/auth/signout';
  }

  private onLogin(step: Extract<Step, { kind: 'login' }>, path: string): Action {
    if (!path.startsWith('/sign-in')) {
      this.loginAttempts = 0;
      return this.advance(path);
    }
    if (++this.loginAttempts > 3) {
      this.skipRole(step.role, 'sign-in failed');
      return this.advance(path, false);
    }
    return { do: 'login', email: step.email, password: step.password };
  }

  private onMeasure(step: Extract<Step, { kind: 'measure' }>, body: TickBody): Action {
    const url = step.route.url;
    if (!url) {
      this.record(step, 'skipped', { note: 'no row to fill the dynamic segment' });
      return this.advance(body.path);
    }
    if (body.measurement) {
      const m = body.measurement as Measurement & { error?: string };
      if (m.error) this.record(step, 'error', { note: m.error, device: body.device });
      else
        this.record(step, 'measured', {
          finalPath: body.path,
          device: body.device,
          measurement: m,
          ...verdict(m, isDashboard(step.route)),
        });
      return this.advance(body.path);
    }
    if (body.path === url) return { do: 'measure' };
    if (!this.navigated) return this.goto(url);
    this.record(step, 'redirected', { finalPath: body.path, device: body.device });
    return this.advance(body.path);
  }

  private advance(path: string, step = true): Action {
    if (step) this.i++;
    this.navigated = false;
    return this.onTick({ path, measurement: null });
  }

  private goto(url: string): Action {
    this.navigated = true;
    return { do: 'goto', url };
  }

  private skipRole(role: SimRole, note: string): void {
    while (this.steps[this.i]?.role === role) {
      const s = this.steps[this.i];
      if (s.kind === 'measure') this.record(s, 'error', { note });
      this.i++;
    }
  }

  private record(
    step: Extract<Step, { kind: 'measure' }>,
    state: SimRow['state'],
    extra: Partial<SimRow>
  ): void {
    const { file, pattern, url } = step.route;
    this.rows.push({ role: step.role, file, pattern, url, state, ...extra });
  }
}
