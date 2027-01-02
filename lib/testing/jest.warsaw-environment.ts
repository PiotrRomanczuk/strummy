/**
 * jsdom with the clock of Warsaw, for a test of a time shown in the machine's zone.
 * The unit suite runs in UTC (jest.global-setup.ts), where a missing conversion looks
 * right. Use it in one file: `@jest-environment ./lib/testing/jest.warsaw-environment.ts`.
 */
import JSDOMEnvironment from 'jest-environment-jsdom';

export default class WarsawEnvironment extends JSDOMEnvironment {
  private zoneBefore = process.env.TZ;

  async setup() {
    await super.setup();
    process.env.TZ = 'Europe/Warsaw';
  }

  async teardown() {
    if (this.zoneBefore === undefined) delete process.env.TZ;
    else process.env.TZ = this.zoneBefore;
    await super.teardown();
  }
}
