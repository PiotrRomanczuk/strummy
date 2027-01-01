import { measureInPage } from './measure';

/**
 * The script the simulator proxy adds to every HTML page. It runs inside the
 * real Safari of the iOS Simulator, asks the proxy what to do on this page
 * (measure it, sign in, go elsewhere) and reports the measurement back.
 * Plain ES5-ish JavaScript: it is served as a file, not compiled by Next.
 */
export function agentScript(settleMs = 3000): string {
  return `(function () {
  if (window.__mobileAuditAgent) return;
  window.__mobileAuditAgent = true;
  var measure = ${measureInPage.toString()};
  function tick(measurement) {
    return fetch('/__audit/tick', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        path: location.pathname,
        measurement: measurement,
        device: { width: window.innerWidth, dpr: window.devicePixelRatio, ua: navigator.userAgent },
      }),
    }).then(function (r) { return r.json(); });
  }
  function setValue(selector, value) {
    var el = document.querySelector(selector);
    if (!el) return false;
    var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  function afterPathChange(from) {
    var started = Date.now();
    var timer = setInterval(function () {
      if (location.pathname !== from || Date.now() - started > 60000) {
        clearInterval(timer);
        setTimeout(run, ${settleMs});
      }
    }, 500);
  }
  function login(action, attempt) {
    var ok = setValue('[data-testid="signin-email"]', action.email) &&
      setValue('[data-testid="signin-password"]', action.password);
    if (!ok) {
      if (attempt < 20) setTimeout(function () { login(action, attempt + 1); }, 1000);
      return;
    }
    setTimeout(function () {
      document.querySelector('[data-testid="signin-button"]').click();
      afterPathChange(location.pathname);
    }, 400);
  }
  function act(action) {
    if (action.do === 'goto') location.href = action.url;
    else if (action.do === 'login') login(action, 0);
    else if (action.do === 'measure') {
      var m;
      try { m = measure(); } catch (e) { m = { error: String(e) }; }
      tick(m).then(act);
    }
  }
  function run() {
    tick(null).then(act).catch(function () { setTimeout(run, 2000); });
  }
  function start() { setTimeout(run, ${settleMs}); }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
})();`;
}
