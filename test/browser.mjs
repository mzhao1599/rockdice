// The page in a real (headless) Chrome: 375 and 1280 px, no sideways scroll, no console errors; typing names, both
// modes, the two-dice view, a 1000-roll duel landing near the exact odds, the tournament, refusals, a share link
// (and a damaged one), markup in a name staying text; print (window.print stubbed, no download can complete);
// true-size PDFs for A4 and Letter (page size from the PDF, the 50 mm bar measured on the rendered page); and the
// release build served with production headers. Screenshots go to test-out/.
// usage: node test/browser.mjs [port]   (uses port and port+1, default 8856/8857)
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { launch, serve } from '../tools/cdp.mjs';
import { ok, note, done } from './lib.mjs';

const root = new URL('..', import.meta.url).pathname, OUT = join(root, 'test-out'), port = +(process.argv[2] || 8856);
mkdirSync(OUT, { recursive: true });
const srv = await serve(root, port), page = await launch(), proof = {};
const STUB = `(() => { if (window.__stub) return; window.__stub = { prints: 0, blobs: 0, clicks: 0 };
  window.print = () => { window.__stub.prints++; };
  const cu = URL.createObjectURL; URL.createObjectURL = b => { window.__stub.blobs++; return 'blob:stub'; };
  HTMLAnchorElement.prototype.click = function () { window.__stub.clicks++; }; })()`;
const ready = () => page.until('window.rockdice && window.rockdice.ready');
const setNames = async text => { await page.eval(`(() => { const i = document.getElementById('names'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input')); })()`); await new Promise(r => setTimeout(r, 450)); };
const click = id => page.eval(`document.getElementById('${id}').click()`);
const txt = id => page.eval(`document.getElementById('${id}').textContent`);

try {
  for (const [w, h, mobile] of [[375, 812, true], [1280, 900, false]]) {
    await page.size(w, h, mobile); await page.go(srv.url); await ready(); await page.eval(STUB);
    const sw = await page.eval('document.documentElement.scrollWidth');
    ok(sw <= w, `${w}px: no sideways scroll (scrollWidth ${sw})`);
    const small = await page.eval(`[...document.querySelectorAll('button, select, input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 38).map(e => e.id || e.textContent)`);
    ok(small.length === 0, `${w}px: every control at least 38 px tall (${small})`);
    writeFileSync(join(OUT, `page-${w}.png`), await page.shot(true));

    await setNames('Ana, Bo, Cyd, Dee, Eve, Fin, Gil, Hal');
    ok(await page.eval('window.rockdice.game.friends.length') === 8, `${w}px: 8 names make 8 dice`);
    ok((await page.eval('location.hash')).startsWith('#p=Ana,Bo,Cyd'), `${w}px: names written to the link`);
    ok(await page.eval(`document.querySelectorAll('#matrix td.circle').length`) === 8, `${w}px: matrix outlines the 8 circle edges`);
    const sw8 = await page.eval('document.documentElement.scrollWidth');
    ok(sw8 <= w, `${w}px: 8 friends still no sideways scroll (${sw8}; the table scrolls inside its box)`);

    await click('mFlips');
    ok(await page.eval(`location.hash.includes('m=flips') && !document.getElementById('viewRow').hidden`), `${w}px: flips mode in link, dice toggle shown`);
    await click('vTwo');
    const two = await page.eval(`(() => { const g = window.rockdice.game, n = g.friends.length, rows = [...document.querySelectorAll('#matrix tr')].slice(1);
      return rows.every((r, i) => [...r.querySelectorAll('td')].every((td, j) => td.classList.contains('circle') === (j === (i + n - 1) % n))); })()`);
    ok(two, `${w}px: two-dice view outlines the reversed circle (next friend beats you)`);
    ok((await txt('edges')).includes('with two dice each'), `${w}px: edge list speaks of two dice`);
    ok(/turns around/.test(await txt('modeNote')), `${w}px: flips note claims the reversal`);
    writeFileSync(join(OUT, `flips-${w}.png`), await page.shot(true));

    // duel: 1000 rolls of the first edge, two dice each; observed share within 5 standard errors of exact
    await page.eval(`(() => { const a = document.getElementById('pickA'); a.value = 1; a.dispatchEvent(new Event('change')); const b = document.getElementById('pickB'); b.value = 0; b.dispatchEvent(new Event('change')); })()`);
    await click('roll1000');
    await page.until('window.rockdice.tally && !window.rockdice.busy', 20000);
    const d = await page.eval(`(() => { const S = window.rockdice, e = S.game.check.edges[0]; return { t: S.tally, w: e.two.w, l: e.two.l, a: S.a, b: S.b }; })()`);
    const N = d.t.a + d.t.b + d.t.tie, p = d.w / 1296, se = Math.sqrt(p * (1 - p) / N);
    ok(N === 1000 && d.a === 1 && d.b === 0, `${w}px: 1000 duels of friend 1 vs friend 0 (${N})`);
    ok(Math.abs(d.t.a / N - p) < 5 * se, `${w}px: friend 1 won ${d.t.a}/1000 with two dice, exact ${d.w}/1296 = ${(100 * p).toFixed(1)}%`);
    proof[`duel${w}`] = { rolls: N, won: d.t.a, lost: d.t.b, ties: d.t.tie, exactWin: `${d.w}/1296` };
    await click('roll1'); await page.until('!window.rockdice.busy');
    ok(await page.eval(`window.rockdice.tally.a + window.rockdice.tally.b + window.rockdice.tally.tie`) === 1001, `${w}px: single animated roll adds one`);
    await click('tourney');
    ok(await page.eval(`document.querySelectorAll('#edges .seen').length`) === 8, `${w}px: tournament plays every edge`);
    writeFileSync(join(OUT, `duel-${w}.png`), await page.shot(true));

    // refusals keep the last good dice
    await setNames('Ann, ann, Bo');
    ok(/twice/.test(await txt('status')) && await page.eval(`document.getElementById('status').className`) === 'err', `${w}px: duplicate names refused with a message`);
    await setNames('Ann, Bo');
    ok(/at least 3/.test(await txt('status')), `${w}px: two names refused`);
    ok(await page.eval('window.rockdice.game.friends.length') === 8, `${w}px: last good circle stays`);
    ok(await page.eval(`['printNets', 'printCard', 'copy'].every(id => document.getElementById(id).disabled)`), `${w}px: Print and Copy are off while the input shows an error`);
    await setNames('Ana, Bo, Cyd, Dee, Eve, Fin, Gil, Hal');
    ok(await page.eval(`['printNets', 'printCard', 'copy'].every(id => !document.getElementById(id).disabled)`), `${w}px: and back on when the names are valid`);
    // R1/R2: Reset, a new friend or a view change in the middle of a roll never leaves the buttons dead; a stale tournament is dropped
    for (const act of ['click:reset', 'pick', 'click:vOne', 'click:mStrong']) {
      await click('roll1000'); await new Promise(r => setTimeout(r, 40));
      if (act === 'pick') await page.eval(`(() => { const a = document.getElementById('pickA'); a.value = 2; a.dispatchEvent(new Event('change')); })()`);
      else await click(act.slice(6));
      await new Promise(r => setTimeout(r, 300));
      ok(await page.eval(`!window.rockdice.busy && !/went wrong/.test(document.getElementById('status').textContent)`), `${w}px: ${act} during a 1000-roll run leaves the page working`);
      await click('roll100'); await page.until('window.rockdice.tally && !window.rockdice.busy', 10000);
      ok(await page.eval('window.rockdice.tally.a + window.rockdice.tally.b + window.rockdice.tally.tie') === 100, `${w}px: after ${act}, Roll 100 times counts exactly 100`);
      await click('mFlips');
    }
    await click('tourney'); await click('vTwo');
    ok(await page.eval(`window.rockdice.tour === null && document.querySelectorAll('#edges .seen').length === 0`), `${w}px: switching view clears the tournament results`);
    // markup in a name is text
    await setNames('<img src=x>, <b>Bo</b>, Cy');
    ok(await page.eval('window.rockdice.names[0] === "<img src=x>" && ![...document.querySelectorAll("img, b")].some(e => e.tagName === "IMG" || e.textContent === "Bo")'), `${w}px: markup in a name is never parsed`);
    ok((await txt('friends')).includes('<img src=x>') && (await txt('matrix')).includes('<b>Bo</b>'), `${w}px: and shows as typed`);

    // print: nets and the numbers card fill the print area; the print dialog is stubbed
    await setNames('Ana, Bo, Cyd, Dee, Eve, Fin, Gil');
    await click('printNets');
    ok(await page.eval(`window.__stub.prints === 1 && document.querySelectorAll('#printArea .page').length === 2`), `${w}px: 7 friends print on 2 pages of nets`);
    await click('printCard');
    ok(await page.eval(`window.__stub.prints === 2 && document.querySelectorAll('#printArea .page').length === 1`), `${w}px: numbers card is 1 page`);
    ok(await page.eval('window.__stub.blobs === 0 && window.__stub.clicks === 0'), `${w}px: no download started`);
  }

  // share link: a friend opening it sees the same dice
  const link = await page.eval('location.href'), dice = await page.eval('JSON.stringify(window.rockdice.game.friends.map(f => f.faces))');
  await page.go('about:blank'); await page.go(link); await ready();
  ok(await page.eval('JSON.stringify(window.rockdice.game.friends.map(f => f.faces))') === dice, 'share link reopens the same dice');
  ok(await page.eval(`document.getElementById('names').value`) === 'Ana, Bo, Cyd, Dee, Eve, Fin, Gil', 'and the same names');
  await page.go('about:blank'); await page.go(srv.url + '#p=%E0%A4%A,b,c'); await ready();
  ok(/damaged/.test(await txt('status')) && await page.eval('window.rockdice.game.friends.length') === 5, 'damaged link: message, default circle, no crash');
  await page.go('about:blank'); await page.go(srv.url + '#p=Zed,Yan,Xia,Wu&m=flips&v=4'); await ready();
  ok(await page.eval(`window.rockdice.mode === 'flips' && window.rockdice.variant === 4 && window.rockdice.names.join() === 'Zed,Yan,Xia,Wu'`), 'hash pins mode and variant');
  await page.eval(`location.hash = '#p=Ann,Bo,Cy&m=strongest&v=1'`); await new Promise(r => setTimeout(r, 300));
  ok(await page.eval(`window.rockdice.names.join() === 'Ann,Bo,Cy' && window.rockdice.mode === 'strongest'`), 'hashchange reloads the circle');

  // Copy link is built from the state: on a first visit (no fragment yet) and after a damaged link
  const CLIP = `navigator.clipboard.writeText = async t => { window.__clip = t; }`;
  await page.size(375, 812, true); await page.go('about:blank'); await page.go(srv.url); await ready(); await page.eval(CLIP); await click('copy');
  await page.until('window.__clip');
  ok(/#p=Ava,Ben,Cleo,Dev,Eli&m=strongest&v=\d+$/.test(await page.eval('window.__clip')), `first visit: copied link carries names, mode and set (${await page.eval('window.__clip')})`);
  await page.go('about:blank'); await page.go(srv.url + '?x=1#p=%E0%A4%A,b,c'); await ready(); await page.eval(CLIP); await click('copy');
  await page.until('window.__clip');
  const c2 = await page.eval('window.__clip');
  ok(!c2.includes('%E0') && !c2.includes('?x=1') && c2.includes('#p=Ava,Ben'), `after a damaged link: copied link is the circle shown (${c2})`);
  await page.go('about:blank'); await page.go(c2); await ready();
  ok(await page.eval('window.rockdice.names.join()') === 'Ava,Ben,Cleo,Dev,Eli', 'the copied link opens that circle');

  // wide names (CJK, W) stay inside their face on the nets and inside their slot on the numbers card
  for (const sheet of ['nets', 'card']) {
    await page.go('about:blank');
    await page.go(`${srv.url}?print=letter&sheet=${sheet}#p=${encodeURIComponent('李雷韩梅梅李雷韩梅梅李')},WWWWWWWWWWWWWWWW,${encodeURIComponent('👩‍👩‍👧👩‍👩‍👧👩‍👩‍👧👩‍👩‍👧👩‍👩‍👧👩‍👩‍👧')},MMMMMMMMMMMMMMMM&m=strongest&v=0`);
    await page.until('window.rockdice && window.rockdice.printReady');
    const widths = await page.eval(`[...document.querySelectorAll('#printArea text.name')].map(t => t.getBBox().width)`);
    const limit = sheet === 'nets' ? 21 : 44;
    ok(widths.length >= 4 && Math.max(...widths) <= limit, `${sheet}: widest name ${Math.max(...widths).toFixed(1)} mm fits ${limit} mm (${widths.length} labels)`);
  }
  // every line of the numbers card ends inside the right margin on both papers (the tie line is long)
  for (const paper of ['a4', 'letter']) {
    await page.go('about:blank'); await page.go(`${srv.url}?print=${paper}&sheet=card#p=Ann,Bo,Cy&m=flips&v=0`);
    await page.until('window.rockdice && window.rockdice.printReady');
    const over = await page.eval(`(() => { const svg = document.querySelector('#printArea svg'), W = svg.viewBox.baseVal.width, out = []; for (const t of svg.querySelectorAll('text')) { const b = t.getBBox(); if (b.x + b.width > W - 10 + 0.01) out.push(t.textContent.slice(0, 30) + ' ends at ' + (b.x + b.width).toFixed(1) + ' of ' + (W - 10)); } return out; })()`);
    ok(over.length === 0, `${paper} card: every text line ends inside the 10 mm margin (${over})`);
  }

  // true-size PDFs: page size from the PDF; the 50 mm bar measured on the page rendered at 96 px per inch
  for (const [paper, wpt, hpt] of [['a4', 595.28, 841.89], ['letter', 612, 792]]) for (const sheet of ['nets', 'card']) {
    await page.size(1000, 1200); await page.go(`${srv.url}?print=${paper}&sheet=${sheet}#p=Ana,Bo,Cyd,Dee,Eve,Fin,Gil,Hal&m=flips&v=0`);
    await page.until('window.rockdice && window.rockdice.printReady');
    const bar = await page.eval(`(() => { const l = [...document.querySelectorAll('#printArea .page:first-child line')].find(l => l.getAttribute('y1') === l.getAttribute('y2') && +l.getAttribute('x2') - +l.getAttribute('x1') === 50); return l.getBoundingClientRect().width; })()`);
    ok(Math.abs(bar - (50 / 25.4) * 96) < 0.5, `${paper} ${sheet}: 50 mm bar is ${(bar * 25.4 / 96).toFixed(2)} mm on screen at 96 px/in`);
    const pdf = await page.pdf(), s = pdf.toString('latin1'), boxes = [...s.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map(m => [+m[1], +m[2]]);
    const pagesN = sheet === 'nets' ? 2 : 1;
    ok(boxes.length === pagesN && boxes.every(([a, b]) => Math.abs(a - wpt) < 1 && Math.abs(b - hpt) < 1), `${paper} ${sheet}: PDF has ${boxes.length} page(s) of ${boxes.map(b => b.join(' x ')).join(', ')} pt (want ${pagesN} of ${wpt} x ${hpt})`);
    const f = join(OUT, `${sheet}-${paper}.pdf`);
    writeFileSync(f, pdf);
    // render page 1 at 300 dpi (macOS Quartz) and measure the bar: 50 mm plus the 0.4 mm end-tick strokes
    const m = spawnSync('python3', [join(root, 'test/pdfbar.py'), f], { encoding: 'utf8' });
    if (m.status === 0) {
      const [W, H, mm] = m.stdout.trim().split(' ').map(Number);
      proof[`pdf_${paper}_${sheet}`] = { pages: boxes.length, pt: boxes[0], raster300dpi: [W, H], barMm: mm };
      ok(Math.abs(mm - 50.4) < 0.3, `${paper} ${sheet}: bar measures ${mm} mm on the PDF rendered at 300 dpi (${W}x${H} px)`);
    } else note(`Quartz render unavailable: PDF raster check skipped (${m.stderr.trim().slice(-80)})`);
  }

  // the release build, served with the production headers
  const dist = mkdtempSync(join(tmpdir(), 'rd-dist-')), led = join(dist, '..', `rd-ledger-${process.pid}.json`);
  const b = spawnSync('node', [join(root, 'tools/release.mjs'), '--out', dist, '--ledger', led], { encoding: 'utf8' });
  ok(b.status === 0, 'release builds');
  const prod = await serve(dist, port + 1, true);
  try {
    await page.size(375, 812, true); await page.go(prod.url + '#p=Ann,Bo,Cy,Di&m=flips&v=2'); await ready();
    ok(await page.eval(`window.rockdice.game.check.ok && window.rockdice.names.length === 4`), 'release page boots from r/<VERSION>/ and checks its set');
    const srcs = await page.eval(`performance.getEntriesByType('resource').map(e => new URL(e.name).pathname).filter(p => p.endsWith('.js'))`);
    ok(srcs.length >= 6 && srcs.every(p => p.startsWith('/r/')), `release loads every module from r/<VERSION>/ (${srcs.length})`);
  } finally { prod.stop(); rmSync(dist, { recursive: true, force: true }); rmSync(led, { force: true }); }

  ok(page.logs.length === 0, `no console errors or exceptions (${page.logs.join(' | ')})`);
} finally { await page.close(); srv.stop(); }
writeFileSync(join(OUT, 'browser-proof.json'), JSON.stringify(proof, null, 1));
note(JSON.stringify(proof));
done('browser');
