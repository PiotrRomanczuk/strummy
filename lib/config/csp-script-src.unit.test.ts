import { cspScriptSrc } from './csp-script-src';

describe('cspScriptSrc (#3747)', () => {
  it('never allows eval in production', () => {
    expect(cspScriptSrc('production')).not.toContain("'unsafe-eval'");
    expect(cspScriptSrc('production')).toContain('https://www.youtube.com');
  });

  it('allows eval in development and test, where React needs it', () => {
    expect(cspScriptSrc('development')).toContain("'unsafe-eval'");
    expect(cspScriptSrc('test')).toContain("'unsafe-eval'");
  });
});
