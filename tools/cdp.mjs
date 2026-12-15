// A tiny Chrome DevTools Protocol driver (no npm): starts a headless Chrome on a free port with a throwaway profile,
// and gives page.eval / page.shot / page.pdf / page.size. Used by test/browser.mjs and tools/og.mjs.
// CHROME=<path> picks the binary; default: Playwright's headless shell if present, else Google Chrome.
import { spawn } from 'child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir, homedir } from 'os';

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const pw = join(homedir(), 'Library/Caches/ms-playwright');
  if (existsSync(pw)) for (const d of readdirSync(pw).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse()) {
    for (const sub of readdirSync(join(pw, d))) { const p = join(pw, d, sub, 'chrome-headless-shell'); if (existsSync(p)) return p; }
  }
  return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
}

export async function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'rockdice-cdp-'));
  const proc = spawn(chromePath(), ['--headless', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    let err = '';
    proc.stderr.on('data', d => { err += d; const m = err.match(/ws:\/\/[^\s]+/); if (m) res(m[0]); });
    proc.on('exit', c => rej(new Error('chrome exited ' + c + '\n' + err)));
    setTimeout(() => rej(new Error('chrome did not start\n' + err)), 20000);
  });
  const port = new URL(wsUrl).port;
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
    else for (const l of listeners) l(m);
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const logs = [];
  listeners.push(m => {
    if (m.method === 'Runtime.exceptionThrown') logs.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  });
  await send('Runtime.enable'); await send('Page.enable');
  const page = {
    logs, send,
    async size(width, height, mobile = false) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); },
    async go(url) {
      let l;
      const loaded = new Promise((res, rej) => {
        l = m => { if (m.method === 'Page.loadEventFired') res(); };
        listeners.push(l); setTimeout(() => rej(new Error('no load event for ' + url)), 20000);
      });
      try {
        const r = await send('Page.navigate', { url });
        if (r.errorText) throw new Error(r.errorText + ' ' + url);
        if (r.loaderId) await loaded; // a same-document (hash-only) navigation has no loader and fires no load event
        else await new Promise(r => setTimeout(r, 200));
      } finally { listeners.splice(listeners.indexOf(l), 1); loaded.catch(() => {}); }
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async until(expr, ms = 10000) { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(expr)) return true; await new Promise(r => setTimeout(r, 50)); } throw new Error('timeout waiting for ' + expr); },
    async shot(full = false) {
      const p = { format: 'png' };
      if (full) { const h = await page.eval('document.documentElement.scrollHeight'), w = await page.eval('document.documentElement.clientWidth'); p.clip = { x: 0, y: 0, width: w, height: h, scale: 1 }; p.captureBeyondViewport = true; }
      return Buffer.from((await send('Page.captureScreenshot', p)).data, 'base64');
    },
    async pdf() { return Buffer.from((await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 })).data, 'base64'); },
    async close() { try { ws.close(); } catch {} proc.kill(); await new Promise(r => setTimeout(r, 200)); rmSync(dir, { recursive: true, force: true }); },
  };
  return page;
}

// Start tools/serve.py on a port (8800-8899 by default rule) and wait until it answers; returns { url, stop }.
export async function serve(dir, port, prod = false) {
  const py = spawn('python3', [new URL('./serve.py', import.meta.url).pathname, String(port), dir, ...(prod ? ['--prod'] : [])], { stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}/`;
  for (let t = 0; t < 100; t++) {
    try { if ((await fetch(url)).ok) return { url, stop: () => py.kill() }; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  py.kill(); throw new Error(`server on ${port} did not start`);
}
